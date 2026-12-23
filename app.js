import {Chess} from './chess.js';
const $=id=>document.getElementById(id), DAY=864e5;
const OPENINGS={
b:{'Sicilian':'e4 c5','French':'e4 e6','Caro-Kann':'e4 c6','Open Game (1…e5)':'e4 e5','Pirc':'e4 d6 d4 Nf6','Scandinavian':'e4 d5','Alekhine':'e4 Nf6','Queen’s Gambit Declined':'d4 d5 c4 e6','Slav':'d4 d5 c4 c6','King’s Indian':'d4 Nf6 c4 g6 Nc3 Bg7','Nimzo-Indian':'d4 Nf6 c4 e6 Nc3 Bb4','Grünfeld':'d4 Nf6 c4 g6 Nc3 d5','Dutch':'d4 f5'},
w:{'1.e4':'e4','1.d4':'d4','English':'c4','Réti':'Nf3','Ruy Lopez':'e4 e5 Nf3 Nc6 Bb5','Italian':'e4 e5 Nf3 Nc6 Bc4','Scotch':'e4 e5 Nf3 Nc6 d4','Queen’s Gambit':'d4 d5 c4','London':'d4 d5 Bf4','Catalan':'d4 Nf6 c4 e6 g3'}};

const PRESETS={...OPENINGS.w,...OPENINGS.b};
const STEPS=[1,3,7,16,35,90,180], CATS=['Black winning','Black edge','Equal','White edge','White winning'];
let S={cards:{},filters:{}};try{Object.assign(S,JSON.parse(localStorage.cm||'{}'))}catch{}
const save=()=>{try{localStorage.cm=JSON.stringify(S)}catch{say('Your progress could not be saved.',true)}};
const say=(t,bad)=>{$('msg').textContent=t;$('msg').className=bad?'bad':'';if(bad)navigator.vibrate?.(120)};
let rows=[],pz,game,sel=null,gen=0,stage='',recent=[];

const sf=new Worker('stockfish.js');let onLine=()=>{},chain=Promise.resolve();
sf.onmessage=e=>onLine(String(e.data));sf.postMessage('uci');
// resolves to [{move,score}], best first, scored for the side to move
function search(fen,multi=1,only){const run=()=>new Promise(res=>{const out=[];onLine=l=>{
 const m=l.match(/ score (cp|mate) (-?\d+).* pv (\S+)/);
 if(m&&!/bound/.test(l))out[+(l.match(/multipv (\d+)/)?.[1]||1)-1]={move:m[3],score:m[1]=='cp'?+m[2]:Math.sign(+m[2]||-1)*(10000-Math.abs(+m[2]))};
 if(l.startsWith('bestmove'))res(out)};
 sf.postMessage('setoption name MultiPV value '+multi);sf.postMessage('position fen '+fen);
 sf.postMessage('go depth 16'+(only?' searchmoves '+only:''))});
 return chain=chain.then(run)}

const category=cp=>cp>200?4:cp>50?3:cp>=-50?2:cp>=-200?1:0;
const show=cp=>Math.abs(cp)>9000?(cp>0?'White':'Black')+' has a forced mate':(cp>0?'+':'')+(cp/100).toFixed(2);
const san=lan=>new Chess(pz.fen).move({from:lan.slice(0,2),to:lan.slice(2,4),promotion:lan[4]}).san;

const patterns=f=>[...f.picks.map(n=>PRESETS[n]),...f.custom.split('\n')].map(l=>l.replace(/\d+\.+/g,' ').replace(/[+#!?]/g,'').trim().split(/\s+/)).filter(p=>p[0]);
const filter=()=>S.filters[$('mode').value]||={picks:[],custom:''};
function matches(moves,list){if(!list.length)return true;const h=moves.replace(/[+#]/g,'').split(' ');
 return list.some(p=>p.every((t,i)=>t=='*'?i<h.length:t.split('/').includes(h[i])))}

async function next(){const g=++gen,mode=$('mode').value,list=patterns(filter());sel=null;stage='wait';
 $('answers').innerHTML='';$('next').hidden=$('reveal').hidden=true;say('Setting up a position…');
 const due=Object.values(S.cards).filter(c=>c.mode==mode&&c.due<=Date.now()&&matches(c.moves,list)).sort((a,b)=>a.due-b.due)[0];
 let pool;if(!due){pool=rows.filter(r=>matches(r.split('\t')[0],list));if(!pool.length){game=null;draw();return say('No positions match this filter. Try fewer moves.',true)}}
 for(let tries=0;;tries++){
  const [moves,fen]=due?[due.moves,due.fen]:pool[Math.random()*pool.length|0].split('\t');
  if(!due&&tries<30&&(recent.includes(fen)||S.cards[mode+fen]))continue;
  pz={mode,moves,fen,review:!!due,wrong:false};game=new Chess(fen);draw();
  const lines=await search(fen,5);if(g!=gen)return;
  // move puzzles skip positions that are already decided
  if(!due&&mode!='eval'&&tries<30&&Math.abs(lines[0].score)>600)continue;
  pz.lines=lines;break}
 recent.push(pz.fen);if(mode=='move')askMove('');else askEval()}

const turn=()=>game.turn()=='w'?'White':'Black';
function askEval(){stage='eval';say(`${pz.review?'Review. ':''}${turn()} to move. Who stands better?`);
 $('answers').innerHTML='';CATS.map((c,i)=>{const b=document.createElement('button');b.textContent=c;b.style.flex='1 0 30%';b.onclick=()=>guess(i);$('answers').append(b)}).reverse()}
function guess(i){const cp=pz.lines[0].score*(game.turn()=='w'?1:-1),right=category(cp),ok=i==right;
 if(!ok)pz.wrong=true;$('answers').innerHTML='';
 const t=`${ok?'Right':'Wrong'}: ${CATS[right]} (${show(cp)}).`;
 if(pz.mode=='mix')return askMove(t+'\n');
 finish();say(t,!ok)}
function askMove(before){stage='move';say(`${before}${pz.review&&!before?'Review. ':''}${turn()} to move. Play the best move.`,before.startsWith('Wrong'))}

function finish(){stage='done';$('next').hidden=false;$('reveal').hidden=true;
 // wrong: back in 10 minutes, then the ladder restarts. Right first time on a new position starts at 3 days.
 const id=pz.mode+pz.fen,old=S.cards[id],c=old||{mode:pz.mode,fen:pz.fen,moves:pz.moves,step:1};
 if(pz.wrong){c.step=0;c.due=Date.now()+6e5}
 else if(!old||old.due<=Date.now()){c.due=Date.now()+STEPS[Math.min(c.step,STEPS.length-1)]*DAY;c.step++}
 S.cards[id]=c;save()}

async function tap(sq){if(stage!='move')return;const p=game.get(sq);
 if(p&&p.color==game.turn()){sel=sq;return draw()}
 if(!sel)return;let mv;try{mv=game.move({from:sel,to:sq,promotion:'q'})}catch{sel=null;return draw()}
 sel=null;stage='wait';draw();say('Checking…');const g=gen;
 const hit=pz.lines.find(l=>l.move==mv.lan)||(await search(pz.fen,1,mv.lan))[0];if(g!=gen)return;
 const loss=pz.lines[0].score-hit.score;
 if(loss<=15){finish();return say(`Right: ${mv.san} ${loss<=0?'is the engine’s top move':'is within 0.15 of the top move'}.`)}
 pz.wrong=true;finish();stage='move';$('next').hidden=true;$('reveal').hidden=false;game.undo();draw();
 say(`Wrong: ${mv.san} ${loss>900?'is a decisive error':'is '+(loss/100).toFixed(2)+' worse than the best move'}. Try another move, or reveal the answers.`,true)}
$('reveal').onclick=()=>{if(stage!='move')return;const top=pz.lines[0].score;stage='done';$('reveal').hidden=true;$('next').hidden=false;
 say('Answers: '+pz.lines.filter(l=>top-l.score<=15).map(l=>san(l.move)).join(', '))};
function draw(){const b=$('board');b.innerHTML='';const targets=sel?game.moves({square:sel,verbose:true}).map(m=>m.to):[];
 if(!game)return;const me=game.turn();
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){const F=me=='w'?f:7-f,R=me=='w'?8-r:r+1,sq='abcdefgh'[F]+R,p=game.get(sq),d=document.createElement('button');
  d.className='sq'+((F+R)%2?' d':'')+(sq==sel?' sel':'')+(targets.includes(sq)?' to':'');
  d.style.cssText='border:0;border-radius:0;padding:0;aspect-ratio:1;flex:none'+(d.className.includes(' d')?'':';background-color:#e4dfc8');
  if(d.className.includes(' d'))d.style.backgroundColor='#5f8a74';
  d.setAttribute('aria-label',sq+(p?' '+p.color+p.type:''));
  if(p){d.innerHTML=`<span class="${p.color}">${{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}[p.type]}\uFE0E</span>`}
  d.onclick=()=>tap(sq);b.append(d)}}


function picks(){const f=filter();$('custom').value=f.custom;$('picks').innerHTML=Object.keys(PRESETS).map(n=>`<label><input type="checkbox" value="${n}"${f.picks.includes(n)?' checked':''}>${n}</label>`).join('')}
$('apply').onclick=()=>{const f=filter();f.custom=$('custom').value;f.picks=[...$('picks').querySelectorAll(':checked')].map(e=>e.value);save();next()};
$('mode').onchange=()=>{picks();next()};$('next').onclick=next;picks();
fetch('positions.txt').then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>{rows=t.split('\n');next()})
 .catch(()=>say('Positions are missing. In GitHub, check that “Build app” has finished.',true));
navigator.storage?.persist?.();navigator.serviceWorker?.register('sw.js');
navigator.serviceWorker?.ready.then(()=>$('off').textContent='Saved on this phone. Works offline.');
