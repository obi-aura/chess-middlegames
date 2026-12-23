"""Builds positions.txt (one middlegame position per game) from over-the-board game found where BOTH players are rated 2400+."""
import io, re, glob, random, zipfile, urllib.request, chess.pgn
MIN_ELO, CAP, FIRST_ISSUE = 2400, 300000, 920
kept, seen, found = [], set(), 0
random.seed(1)

def use(text):
    h = dict(re.findall(r'\[(\w+) "([^"]*)"\]', text))
    try:
        if min(int(h['WhiteElo']), int(h['BlackElo'])) < MIN_ELO: return
    except (KeyError, ValueError): return
    if h.get('Site', '').endswith(' INT') or 'online' in h.get('Event', '').lower() or 'FEN' in h or 'Variant' in h: return
    game = chess.pgn.read_game(io.StringIO(text))
    if not game or game.errors: return
    moves = list(game.mainline_moves())
    name = lambda k: h.get(k, '').split(',')[0].lower()
    sig = hash((name('White'), name('Black'), h.get('Date', '')[:4], tuple(moves)))
    if sig in seen: return
    seen.add(sig)
    # Middlegame (after Lichess): from move 11, once 10 or fewer pieces (not pawns/kings) remain or a back rank
    # has thinned to under 4, or anyway from move 16; it ends at 6 or fewer pieces.
    global found
    b, sans, options = game.board(), [], []
    for i, m in enumerate(moves[:-4]):
        if i >= 20:
            pieces = chess.popcount(b.occupied & ~b.pawns & ~b.kings)
            if pieces <= 6: break
            sparse = any(chess.popcount(b.occupied_co[c] & r) < 4 for c, r in ((True, chess.BB_RANK_1), (False, chess.BB_RANK_8)))
            if i >= 30 or pieces <= 10 or sparse: options.append(b.fen())
        if i < 20: sans.append(b.san(m))
        b.push(m)
    if not options: return
    found += 1
    row = ' '.join(sans) + '\t' + random.choice(options)
    if len(kept) < CAP: kept.append(row)
    elif random.randrange(found) < CAP: kept[random.randrange(CAP)] = row

def add(stream):
    game = []
    for line in stream:
        if line.startswith('[Event ') and game:
            use(''.join(game)); game = []
        game.append(line)
    use(''.join(game))

def add_file(source, name):
    if name.lower().endswith('.zip'):
        with zipfile.ZipFile(source) as z:
            for f in z.namelist():
                if f.lower().endswith('.pgn'): add(io.TextIOWrapper(z.open(f), encoding='latin-1'))
    elif name.lower().endswith('.pgn'):
        with open(source, encoding='latin-1') as f: add(f)

# Your own collections first: files in the repository or in the "games" release
for f in glob.glob('*.pgn') + glob.glob('extra/**/*', recursive=True):
    add_file(f, f); print(f, len(seen), flush=True)

n, misses = FIRST_ISSUE, 0
while misses < 5 or n < 1650:
    try:
        req = urllib.request.Request(f'https://theweekinchess.com/zips/twic{n}g.zip', headers={'User-Agent': 'Mozilla/5.0'})
        add_file(io.BytesIO(urllib.request.urlopen(req, timeout=60).read()), 'twic.zip')
        misses = 0; print(n, len(seen), flush=True)
    except Exception as e:
        misses += 1; print(n, 'skipped', e, flush=True)
    n += 1

print('games used:', len(seen))
if len(seen) < 1000: raise SystemExit('Too few games found - see the messages above')
random.shuffle(kept)
open('positions.txt', 'w').write('\n'.join(kept))
