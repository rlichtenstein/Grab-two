import{ROOMS,IT,SPELLS,FOES}from'./rooms.js';
import{music}from'./music.js';
import{ATT,shapes,pic,at,scene,body}from'./draw.js';
import{comicSvg,comicPng}from'./comic.js';
import{rude}from'./safe.js';

// In the iPhone app this is the bridge to the native side (ios/GrabTwo/GameViewController.swift). On the web it does not exist and nothing below that asks for it shows.
const APP=window.GrabTwoApp,SITE=APP?.site||location.origin;

const fighter=(i,m,cls='fight')=>`<svg class="${cls}" viewBox="-10 -6 84 82" aria-hidden="true" ${ATT}>${shapes(body('rb'[i],m))}</svg>`;

const TIERS={3:[1,2,4],5:[1,2,3,3,4],7:[1,2,2,3,3,4,4]};
const WAIT=['The judge is putting on tiny glasses.','The judge is re-reading the bit about the explosion.','The judge has asked for a snack.','The judge is measuring the blast radius.','The judge is laughing. Nobody knows at whom.'];

/* ---------- state ---------- */
const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const KEY='grab-two-1';
const store={get(k){try{return JSON.parse(localStorage.getItem(KEY+k))}catch{return null}},set(k,v){try{localStorage.setItem(KEY+k,JSON.stringify(v))}catch{}}};
let set={mode:'net',level:1,rounds:5,secs:60,music:1,a:'',b:'',...(store.get('set')||{})};
// rooms and spells already played on this device, so new games open the ones you haven't seen for longest
let seen=store.get('seen')||(store.get('set')?Object.fromEntries('kitchen garage circus dungeon pirate versailles ice lab moon bathroom'.split(' ').map(k=>[k,1])):{});
if(!seen.v3){for(let i=0;i<21;i++)if(i!==16)seen[i]||=1;seen.v3=1} // deal the newest spells first
const fresh=a=>shuf(a).sort((x,y)=>(seen[x]||0)-(seen[y]||0))[0];
let G=null,O=null,run=0,cpuJob=null,tts=null,mic=null,micOn=false,speaking=false;
const save=()=>{store.set('set',set);if(O)store.set('net',{O:{...O,busy:0},G});else if(G)store.set('game',G.phase!=='final'?G:null)};
const cpu=()=>!G.duo&&!G.net;
music.state=()=>({on:set.music,room:G?now().room:'title',vol:micOn?0:speaking?.1:G?.phase==='attack'?.38:.5,hurry:(G?.phase==='pick'||G?.phase==='attack')&&G.left<10000});

const now=()=>G.plan[G.r],step=()=>G.steps[G.s];

function makePlan(){
  const used=[],plan=[],sp=[];
  for(const t of TIERS[set.rounds]){const k=fresh(Object.keys(ROOMS).filter(k=>ROOMS[k].t===t&&!used.includes(k)));used.push(k)}
  const strays=shuf(Object.keys(IT).filter(i=>!used.includes(IT[i].k)));
  TIERS[set.rounds].forEach((t,i)=>{
    const own=shuf(ROOMS[used[i]].it.map((_,j)=>used[i]+'.'+j)).slice(0,6);
    const s=+fresh(SPELLS.map((_,j)=>j).filter(j=>SPELLS[j].t===t&&!sp.includes(j)));sp.push(s);
    plan.push({room:used[i],items:shuf([...own,strays.pop(),strays.pop()]),spell:s})});
  return plan;
}
const makeGame=(plan,secs,names,x)=>({duo:false,level:set.level,rounds:plan.length,secs,names,r:0,plan,bag:[[],[]],spells:[],log:[],wins:[0,0],pts:[0,0],...x});
function newGame(){
  const duo=set.mode==='duo';O=null;
  G=makeGame(makePlan(),set.secs,[set.a.trim()||(duo?'Player 1':'Red'),duo?(set.b.trim()||'Player 2'):FOES[set.level].n],{duo});
  startRound();
}
function startRound(){
  run++;G.phase='intro';G.s=0;G.picks=[[],[]];G.texts=['',''];G.cpu=null;G.last=null;G.n=crypto.randomUUID();G.spells.push(now().spell);
  seen[now().room]=seen[now().spell]=Date.now();store.set('seen',seen);
  const f=G.r%2,o=1-f;
  G.steps=G.duo?[{k:'pick',p:f},{k:'pick',p:o,pass:1},{k:'attack',p:o},{k:'attack',p:f,pass:1}]:[{k:'pick',p:G.net?O.slot:0},{k:'attack',p:G.net?O.slot:0}];
  cpuJob=null;if(cpu())cpuGo();
  draw();
}
function go(at=Date.now()){const st=step();G.phase=st.k;G.deadline=at+(st.k==='pick'?30:G.secs)*1000;G.left=G.deadline-Date.now();G.warned=0;draw();if(st.k==='attack')$('#atk')?.focus()}
function endStep(){
  const{k,p}=step();
  if(k==='pick'){const pk=G.picks[p];for(const i of shuf(now().items))if(pk.length<2&&!pk.includes(i))pk.push(i);G.bag[p].push(...pk)}
  else{if(micOn)mic?.stop().catch(()=>{});return void checkAttack(p)}
  stepDone(k,p);
}
function stepDone(k,p){
  if(G.net)return netStep(k,p);
  if(++G.s<G.steps.length){G.phase='gate';draw()}else judge();
}
/* ---------- keeping it friendly ----------
   An attack is read before anyone else sees it: by the word list here, then by the server (lib/safe.js) if it is going to an AI or another device.
   The server reads it again before it uses it, so skipping this gets nobody anywhere. */
async function checkAttack(p){
  const mine=run,t=G.texts[p].trim(),late=G.left<=0,here=()=>mine===run&&G?.phase==='checking';
  $('#atk')?.blur(); // or iOS can leave its keyboard bar behind
  G.phase='checking';draw();
  let ok=!t||!rude(t);
  if(ok&&t&&(G.net||aiReady()))try{ok=!!(await post('safe',{a:'check',text:t})).ok}
    catch{if(!here())return;if(G.net){G.phase='unread';return draw()}} // on one device the judge's own check comes next
  if(!here())return;
  if(!ok&&!(late&&G.warned)){G.warned=1;G.phase='attack';G.left=30000;G.deadline=Date.now()+G.left;draw();return $('#atk')?.focus()}
  if(!ok)G.texts[p]=''; // the clock ran out on it a second time
  stepDone('attack',p)}
const nameFine=()=>{if(![set.a,set.mode==='duo'?set.b:''].some(rude))return true;note='That name can’t go in. Pick another one.';shown='title';draw();scrollTo(0,0)};
let rep=null,foe=null; // what is being reported, and who is being blocked. Both keep their own copy, in case the game closes meanwhile
const WHY=[['story','The story'],['picture','The picture'],['attack','What a player wrote'],['name','A player’s name'],['other','Something else']];
const reportBtn=r=>`<button class="quiet" data-a="report" data-r="${r}">Report</button>`;
const blockBtn=()=>G?.net&&O?`<button class="quiet" data-a="block">Block ${esc(them())}</button>`:'';
setInterval(()=>{
  if(G?.phase==='count'){const n=Math.ceil((G.at-srv())/1000),c=$('#num');if(n<=0)go(G.at-O.off);else if(c&&c.textContent!==String(n))c.textContent=n;return}
  if(!G||(G.phase!=='pick'&&G.phase!=='attack'))return;
  const total=(G.phase==='pick'?30:G.secs)*1000;G.left=Math.max(0,G.deadline-Date.now());
  const c=$('.clock');if(c){c.textContent=Math.ceil(G.left/1000);$('.track i').style.width=G.left/total*100+'%';$('.bar').classList.toggle('hurry',G.left<10000)}
  if(G.left<=0)endStep();
},200);

/* ---------- the shop ----------
   Each round the AI judges uses up one battle; players can always score rounds themselves for nothing. The server keeps the count (lib/purse.js), and says on:0 while there is no paywall.
   In the iPhone app Apple sells the packs. It also wants a clear yes before anything is sent to an AI. */
let panel='',after=null; // 'ask', 'shop' or 'back' covers the current screen
const shop={on:0,left:0,packs:null,busy:false,note:'',mail:false,added:0};
// this device's battles belong to whoever knows this secret, so it is made here and never shown
const WALLET=APP?.wallet||store.get('wallet')||(()=>{const w='web-'+btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/[+/=]/g,c=>({'+':'-','/':'_'})[c]||'');store.set('wallet',w);return w})();
const aiSaid=()=>APP?store.get('ai'):1,aiReady=()=>aiSaid()===1&&(!shop.on||shop.left>0);
const battles=n=>`${n} judged battle${n===1?'':'s'}`;
// a finished purchase closes the shop: to the title, or to the fight that was waiting for the judge
const bought=n=>{if(panel==='shop'){shop.added=n;A.shut()}else{const e=$('#left');if(e)e.textContent=battles(shop.left)+' left'}};
const shopChanged=c=>{const was=shop.on,paid=APP&&shop.busy&&c.note===''&&c.left>shop.left;Object.assign(shop,c);if(paid)return bought(shop.packs.find(x=>x.id===shop.want).battles);if(panel==='shop'||panel==='back'||was!==shop.on&&!G&&!O&&!splash&&!document.activeElement?.matches('input'))draw();else{const e=$('#left');if(e)e.textContent=battles(shop.left)+' left'}};
const count=()=>post('shop',{a:'open'}).then(j=>shopChanged(APP?{on:j.on,left:j.left||0}:j)).catch(()=>{});
const openShop=()=>{shop.note='';panel='shop';if(APP)APP.post('packs');count();draw()};
const SHOPERR={offline:'No connection. Try again in a moment.',limit:'Too many tries for now. Wait a little and try again.',email:'That doesn’t look like an email address.',code:'That code isn’t right, or it has run out. Check it, or ask for a new one.',mail:'The email couldn’t be sent. Try again in a moment.'};
const shopTry=async(f,oh)=>{shopChanged({busy:true,note:''});try{await f()}catch(e){shopChanged({note:oh||SHOPERR[e?.code]||'That didn’t work, and nothing was charged. Try again in a moment.'})}finally{shopChanged({busy:false})}};
function gate(fn,net){ // before a new game
  if(aiSaid()==null||net&&aiSaid()!==1){after=()=>gate(fn,net);panel=net&&aiSaid()===0?'asknet':'ask';return draw()}
  if(net==='host'&&shop.on&&shop.left<1){after=null;return openShop()}
  fn()}
if(APP)APP.update=shopChanged;

/* ---------- the AI: lives on the server, see /api ---------- */
const list=a=>a.map(i=>IT[i].n).join(', ')||'nothing';
async function post(u,b){
  let r;try{r=await fetch('/api/'+u,{method:'POST',headers:{'content-type':'application/json','x-wallet':WALLET},body:JSON.stringify(b)})}catch{throw{code:'offline'}}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw{code:j.error||'bad'};return j}
const past=p=>G.log.map(l=>l.texts[p]||'');
function cpuCanned(){
  const it=shuf(now().items).slice(0,2),[a,b]=it.map(i=>IT[i].n),s=SPELLS[now().spell].n;
  return{items:it,text:shuf([`I cast ${s} on the ${a}, then use the ${b} to launch it straight at your head!`,`First the ${b} distracts you. Then I cast ${s} and drop the ${a} on you from the ceiling!`,`I balance the ${a} on top of the ${b}, shout "${s}!" and run away giggling while it all lands on you.`])[0]};
}
function cpuGo(){
  const mine=run,pl=now();
  cpuJob=(async()=>{
    let out;
    try{
      if(!aiReady())throw 0;
      const v=await post('ai',{k:'cpu',q:{level:G.level,room:pl.room,items:pl.items,bag:G.bag[1],spells:G.spells,past:past(1)}});
      const n=[...new Set((v.items||[]).map(x=>(x|0)-1))].filter(x=>pl.items[x]);
      if(n.length<2||!v.attack)throw 0;
      out={items:n.slice(0,2).map(x=>pl.items[x]),text:String(v.attack).slice(0,600)};
    }catch(e){if(mine!==run)return null;out=cpuCanned()}
    if(mine===run)G.cpu=out;
    return out})();
}
async function judge(){
  if(G.net)return netJudge('judge');
  const mine=run;G.phase='judging';draw();
  if(cpu()){
    if(!G.cpu){if(!cpuJob)cpuGo();await cpuJob;if(mine!==run)return}
    if(!G.texts[1]){G.picks[1]=G.cpu.items;G.bag[1].push(...G.cpu.items);G.texts[1]=G.cpu.text;save()}
  }
  if(aiSaid()!==1){G.phase='hand';return draw()}
  if(!aiReady()){G.phase='stuck';G.err='broke';return draw()}
  try{
    const o=Math.random()<.5?[0,1]:[1,0]; // the judge never knows who is who
    const v=await post('ai',{k:'judge',o,n:G.n,q:{room:now().room,spells:G.spells,f:o.map(p=>({picks:G.picks[p],bag:G.bag[p],past:past(p),text:G.texts[p]}))}});
    if(mine!==run)return;
    count();
    const sc=[];o.forEach((p,i)=>sc[p]=v.f[i]);
    const u=v.scene&&[];v.scene&&o.forEach((p,i)=>u[p]=v.scene.u[i]);
    finish(sc,v.battle.replace(/\[([12])\]/g,(_,n)=>G.names[o[n-1]]),v.scene&&{...v.scene,u},v.pid);
  }catch(e){if(mine!==run)return;G.phase='stuck';G.err=e?.code||'bad';if(G.err==='broke')shop.on=1,shop.left=0;draw()}
}
function finish(sc,story,scene,pid){
  const t=sc.map(s=>s.c+s.d),d=t[0]-t[1]||sc[0].c-sc[1].c,win=d>0?0:d<0?1:-1;
  sc.forEach((_,p)=>{G.pts[p]+=t[p];if(win===p||win<0)G.wins[p]++});
  G.log.push({room:now().room,picks:G.picks,texts:G.texts,sc,story,win,scene,pid});G.phase='result';draw();
}

/* ---------- two phones ----------
   O.doc is what this player has done, round by round, with server times; O.other is what the server lets us see of the other player.
   Both phones run the same rules over the two sets of notes, so they always agree on what happens next and when. */
const srv=()=>Date.now()+(O?.off||0);
const mineR=()=>O.doc.rounds[G.r]||(O.doc.rounds[G.r]={}),theirs=()=>O.other?.g===O.g&&O.other.rounds[G.r]||{};
const them=()=>O.other?.name||(O.slot?'Player 1':'Player 2');
let timer=0;
function openRoom(j){
  O={code:j.code,slot:j.slot,key:j.key,g:j.meta.g,meta:j.meta,off:j.now-Date.now(),best:1e9,other:null,res:[],doc:{name:set.a.trim(),g:j.meta.g,rev:1,rounds:[]}};G=null;history.replaceState(null,'','?room='+j.code);draw();sync()}
async function sync(x){
  clearTimeout(timer);if(!O)return;const o=O,t=Date.now();
  if(o.busy&&!x)return void(timer=setTimeout(sync,300));o.busy=1;let err;
  try{
    const j=await post('room',{a:'sync',...x,code:o.code,slot:o.slot,key:o.key,g:o.g,doc:o.doc,meta:o.slot?undefined:o.meta});if(O!==o)return;
    const trip=Date.now()-t;if(trip<o.best){o.best=trip;o.off=j.now-(t+trip/2)}
    o.lost=0;if('other'in j)o.other=j.other;if(j.res)j.res.forEach((v,i)=>{if(v&&j.g===o.g)o.res[i]=v});if(j.meta)o.next=j.meta;
  }catch(e){err=e;if(O!==o)return;if(e.code==='gone'||e.code==='full'){O=null;G=null;store.set('net',null);history.replaceState(null,'','/');note=e.code==='gone'?'That room has closed.':'That room is full.';return draw()}
    o.lost=(o.lost||0)+1}
  o.busy=0;netTick();
  if(O===o)timer=setTimeout(sync,document.hidden?5000:G&&(G.phase==='pick'||G.phase==='attack')?3000:1000);
  if(x&&err)throw err;
}
const tell=()=>{O.doc.rev++;save();sync()};
function netTick(){ // move on whenever both sets of notes say so
  if(!O)return;
  const ready=O.other&&O.other.name!=null;
  if(O.next&&O.next.g!==O.g&&(!G||G.phase==='final')){O.meta=O.next;O.g=O.next.g;O.doc.g=O.g;O.doc.rounds=[];O.doc.rev++;O.res=[];O.next=null;G=null}
  if(!G){if(!ready||O.other.g!==O.g)return refresh();
    const nm=[O.doc.name||(O.slot?'Player 2':'Player 1'),them()];if(O.slot)nm.reverse();if(nm[0]===nm[1])nm[1]+=' 2';
    G=makeGame(O.meta.plan,O.meta.secs,nm,{net:1});return startRound()}
  const a=mineR(),b=theirs();
  if(G.phase==='intro'&&a.in&&b.in){G.at=Math.max(a.in,b.in)+3500;G.phase='count';return draw()}
  if(G.phase==='held'&&b.t1){G.at=Math.max(a.t1,b.t1)+4000;G.s=1;G.phase='count';return draw()}
  if(G.phase==='sent'&&b.t2){G.phase='judging';G.since=Date.now();draw();if(!O.slot)netJudge('judge');return}
  if((G.phase==='judging'||G.phase==='stuck'||G.phase==='hand')&&O.res[G.r]){
    const v=O.res[G.r],o=1-O.slot;if(!b.picks)return;
    G.picks[o]=b.picks.filter(i=>IT[i]);G.bag[o].push(...G.picks[o]);G.texts[o]=String(b.text||'');
    if(!O.slot&&v.story)count(); // the player who made the challenge pays for the judge
    return finish(v.sc,v.story.replace(/\[([01])\]/g,(_,n)=>G.names[n]),v.scene,v.pid)}
  if(G.phase==='judging'&&O.slot&&!O.asking&&Date.now()-G.since>25000)netJudge('judge');
  refresh();
}
function netStep(k,p){const a=mineR();
  if(k==='pick'){a.picks=G.picks[p];a.t1=srv();G.phase='held'}else{a.text=G.texts[p].trim();a.t2=srv();G.phase='sent'}
  draw();tell();netTick()}
async function netJudge(a,sc){
  if(O.asking)return;const o=O;o.asking=1;if(G.phase!=='judging'){G.phase='judging';G.since=Date.now();draw()}
  try{while(o.busy)await new Promise(r=>setTimeout(r,100));await sync({a,r:G.r,sc})}
  catch(e){if(O===o&&G?.phase==='judging'&&e.code!=='busy'&&e.code!=='early'){G.phase='stuck';G.err=e.code;draw()}}
  finally{o.asking=0}
}
const status=()=>O.lost>2?'Lost the connection. Trying again.':!G?'Waiting for the other player to join.':G.phase==='intro'?(mineR().in?`Waiting for ${them()} to be ready.`:theirs().in?`${them()} is ready and waiting for you.`:''):G.phase==='held'?`${them()} is still choosing.`:G.phase==='sent'?`${them()} is still writing.`:'';
function refresh(){const e=$('#net');if(e){const t=status();if(e.textContent!==t)e.textContent=t}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&O)sync()});

let note='',blockedNote='';
/* ---------- screens ---------- */
const me=p=>`--me:var(--${'ab'[p]})`;
const clock=(t,btn='')=>`<div class="bar ${btn&&'act'}"><b>${t}</b><span class="clock" role="timer">${Math.ceil(G.left/1000)}</span>${btn}<div class="track"><i style="width:100%"></i></div></div>`;
const seg=(id,label,opts)=>`<fieldset><legend>${label}</legend><div class="seg">${opts.map(([v,t,s])=>`<button type="button" data-a="set" data-k="${id}" data-v="${v}" aria-pressed="${String(set[id])===String(v)}">${t}${s?`<small>${s}</small>`:''}</button>`).join('')}</div></fieldset>`;
const score=()=>`<div class="score"><div>${esc(G.names[0])}</div><strong>${G.wins[0]} : ${G.wins[1]}</strong><div>${esc(G.names[1])}</div></div>`;
// browsers stay silent until the first touch, so the title screen says so until the music is really playing
const hint=()=>{const b=$('#tap');if(b)b.hidden=!set.music||music.live()};
music.changed=hint;
const TAP='<button id="tap" data-a="tap" hidden>Tap for music</button>';
const tuneBtn=()=>`<button class="quiet" data-a="tune">Turn music ${set.music?'off':'on'}</button>`;
const said=(l,p)=>esc(l.texts[p].trim())||'<em>Froze and said nothing.</em>';
const hero=(fit='slice')=>{
  const rays=[...Array(18)].map((_,i)=>{const a=i*20*Math.PI/180,b=a+.17;return `M200 130L${200+700*Math.cos(a)} ${130+700*Math.sin(a)}L${200+700*Math.cos(b)} ${130+700*Math.sin(b)}Z`}).join('');
  const f=(i,m,x)=>`<g transform="translate(${x} 104) scale(1.5)">${shapes(body('rb'[i],m))}</g>`;
  return `<svg class="hero" viewBox="0 0 400 240" preserveAspectRatio="xMidYMax ${fit}" aria-hidden="true" ${ATT}><rect x="-300" y="-200" width="1000" height="500" fill="#ff8a1f" stroke="none"/><path d="${rays}" fill="#ffb02e" stroke="none"/>
  <path d="M-300 206H700V300H-300Z" fill="#ffcf33"/>${f(0,'win',40)}${f(1,'shock',264)}
  ${at(ROOMS.kitchen.it[1][1],150,120,1.5,38)}<path d="M176 70C196 44 214 38 226 38M172 88C190 70 200 64 210 62" fill="none" stroke-width="4"/>
  ${at(ROOMS.kitchen.it[0][1],246,60,1.55,64)}</svg>`};
// The way in. Phones allow no sound before a tap, so this tap is what lets the music play on the page after it.
let splash=true;
const appBar=()=>APP&&aiSaid()===0||shop.on?`${shop.added?`<p role="status" style="text-align:center"><b>${shop.added} battles added. Thank you!</b></p>`:''}<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 6px 16px">${aiSaid()===0?'<b>You score the rounds</b><button class="quiet" data-a="ask">Use the AI judge</button>':`<b id="left">${battles(shop.left)} left</b><button class="quiet" data-a="shop">Get more</button>`}</div>`:'';
const appLinks=()=>APP?`<div style="text-align:center"><button class="quiet" data-a="ask">About the AI judge</button><button class="quiet" data-a="page" data-p="privacy">Privacy</button><button class="quiet" data-a="page" data-p="support">Help</button></div>`:'';
const askPanel=net=>`<div class="stack" style="padding-top:22px"><div class="mid stack"><div style="display:flex">${fighter(0,'ready')}${fighter(1,'ready')}</div><h2>Can an AI judge read your attacks?</h2></div>
  <div class="card stack"><p>It checks that each attack is fine for a family game, scores it, and writes what happens in the battle.</p><p><b>What gets sent:</b> what you write, plus the items, spells and room. Not the name you typed.</p><p><b>Who gets it:</b> Claude, made by Anthropic. If Claude is busy, Meta or Mistral. Google’s AI paints the picture.</p><p>Don’t put anything private in an attack.</p></div>
  <button class="go" data-a="aiyes">Yes, use the AI judge</button>${net?'<p style="text-align:center">Fights between two devices need the AI judge.</p><button class="quiet" data-a="shut">Go back</button>':'<button class="quiet" data-a="aino">No, we’ll score it ourselves</button>'}<button class="quiet" data-a="page" data-p="privacy">Read the privacy page</button></div>`;
const V={
checking(){return `<div class="stack mid" style="padding-top:14vh">${fighter(step().p,'ready','fight wob')}<h2>Checking your attack</h2></div>`},
unread(){return `<div class="stack mid" style="padding-top:10vh">${fighter(O.slot,'shock')}<h2>We couldn’t check your attack</h2><p>Every attack is checked before the other player sees it. Yours is safe here. Try again in a moment.</p>
  <button class="go" data-a="recheck">Try again</button><button class="quiet" data-a="quit">Leave the game</button></div>`},
report(){const x=rep;return x.sent?`<div class="stack" style="padding-top:22px"><div class="mid stack">${fighter(1,'win')}<h2>Thank you. Your report is in.</h2></div><p class="card" role="status"><b>Report number ${esc(x.sent)}.</b> We read every report, and we can stop players who break the rules.</p>
  ${x.net?`<button class="go" data-a="block" style="background:var(--a)">Block ${esc(x.them)} too</button>`:''}<button class="go" data-a="shut">Done</button></div>`:`<div class="stack" style="padding-top:22px"><h2>Report round ${x.r+1}</h2>
  <fieldset><legend>What was wrong?</legend><div class="stack" style="gap:8px">${WHY.map(([k,t])=>`<button type="button" class="pickone" data-a="why" data-k="${k}" aria-pressed="${x.why===k}">${t}</button>`).join('')}</div></fieldset>
  <label for="rn"><b>Anything to add? You don’t have to.</b><textarea id="rn" maxlength="500" style="margin-top:6px">${esc(x.note)}</textarea></label>
  <p>This sends us what was written in this round, the names, the story and the picture.</p>${x.err?`<p class="card" role="alert"><b>${esc(x.err)}</b></p>`:''}
  <button class="go" data-a="sendreport" ${x.why&&!x.busy?'':'disabled'}>${x.busy?'Sending':'Send the report'}</button><button class="quiet" data-a="shut">Go back</button></div>`},
block(){return `<div class="stack" style="padding-top:22px"><div class="mid stack">${fighter(1-foe.slot,'shock')}<h2>Block ${esc(foe.name)}?</h2></div><p class="card">The game ends now. You two can’t join each other’s rooms any more. You can undo this on the title screen.</p>${foe.err?`<p class="card" role="alert"><b>${esc(foe.err)}</b></p>`:''}
  <button class="go" data-a="blockyes" style="background:var(--a)" ${foe.busy?'disabled':''}>Block ${esc(foe.name)}</button><button class="quiet" data-a="shut">Go back</button></div>`},
blocked(){const a=store.get('blocked')||[];return `<div class="stack" style="padding-top:22px"><h2>Blocked players</h2>${a.map(x=>`<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 6px 16px"><b>${esc(x.name)}</b><button class="quiet" data-a="unblock" data-id="${esc(x.id)}">Unblock</button></div>`).join('')||'<p>Nobody is blocked.</p>'}${blockedNote?`<p class="card" role="alert"><b>${esc(blockedNote)}</b></p>`:''}<button class="go" data-a="shut">Done</button></div>`},
ask(){return askPanel()},asknet(){return askPanel(1)},
shop(){const p=shop.packs||[];return `<div class="stack" style="padding-top:22px"><div class="mid stack"><div style="display:flex">${fighter(0,'win')}${fighter(1,'win')}</div><h2>${shop.left?battles(shop.left)+' left':'You’re out of judged battles'}</h2></div>
  ${shop.note?`<p class="card" role="status"><b>${esc(shop.note)}</b></p>`:''}${shop.note&&shop.left&&G?'<button class="go" data-a="shut" style="background:var(--b)">Back to the fight</button>':''}
  <div class="card stack"><p>Each round the AI judge scores uses one battle, and comes with a painted picture when the artist is free. If the judge doesn’t answer, you keep the battle.</p>${APP?'':'<p>Challenge a friend and they play free. Only you use battles.</p>'}<p>Score rounds yourselves and you can play as much as you like for free.</p></div>
  ${p.map(x=>`<button class="go" data-a="buy" data-id="${esc(x.id)}" ${shop.busy?'disabled':''}>${x.battles} battles for ${esc(x.price)}</button>`).join('')||`<p style="text-align:center" role="status">${shop.note?'':APP?'Asking the App Store for prices.':shop.packs?'Battles aren’t on sale just now.':'Getting the prices.'}</p>`}
  <p style="font-size:15px;text-align:center">${APP?'Battles stay on this iPhone and can’t be moved to another one.':'You pay on Stripe’s page, which adds any sales tax. Battles stay in this browser.'+(shop.mail?' Use an email you can open: it’s how you move them to another device.':'')}</p>${!APP&&shop.mail?'<button class="quiet" data-a="back">Move battles I bought to this device</button>':''}${APP?'':'<div style="text-align:center"><button class="quiet" data-a="page" data-p="privacy">Privacy</button><button class="quiet" data-a="page" data-p="support">Help</button></div>'}<button class="quiet" data-a="shut">${G?'Back to the fight':'Done'}</button></div>`},
back(){return `<div class="stack" style="padding-top:22px"><h2>Move your battles here</h2><p>Type the email you used when you paid. We’ll send it a code.</p>
  <div class="names" style="grid-template-columns:1fr"><label for="em">Email<input id="em" type="email" autocomplete="email" maxlength="190" value="${esc(shop.email||'')}"></label></div>
  <button class="go" data-a="code" ${shop.busy?'disabled':''} ${shop.sent?'style="background:var(--b)"':''}>${shop.sent?'Send a new code':'Send me a code'}</button>
  ${shop.sent?`<div class="names" style="grid-template-columns:1fr"><label for="cd">Six-digit code<input id="cd" inputmode="numeric" autocomplete="one-time-code" maxlength="7"></label></div><button class="go" data-a="move" ${shop.busy?'disabled':''}>Move my battles</button>`:''}
  ${shop.note?`<p class="card" role="status"><b>${esc(shop.note)}</b></p>`:''}<button class="quiet" data-a="shop">Go back</button></div>`},
splash(){const code=new URLSearchParams(location.search).get('room');return `<button class="splash" data-a="enter">${hero('meet')}<span class="logo">Grab Two <br>and Fight!</span>${code?'<b>You’ve been challenged!</b>':''}<span class="go">${code?'Tap to answer':'Tap to play'}</span></button>`},
title(){const old=store.get('game'),net=set.mode==='net',code=new URLSearchParams(location.search).get('room');return `${hero()}${TAP}
  <div class="stack" style="margin-top:14px"><h1>Grab Two and Fight!</h1><p>A random room. Thirty seconds to grab two things. One minute to describe the most creative, most deadly attack you can make with them.</p>
  ${note?`<p class="card"><b>${esc(note)}</b></p>`:''}
  ${old&&!code?`<button class="go" data-a="resume" style="background:var(--b)">Continue round ${old.r+1} of ${old.rounds}</button>`:''}</div>
  ${code?`<div class="opts"><div class="names" style="grid-template-columns:1fr"><label for="na">Your name<input id="na" maxlength="14" autocomplete="off" value="${esc(set.a)}" placeholder="Player 2"></label></div>
  <button class="go" data-a="join">Join room ${esc(code.toUpperCase().slice(0,4))}</button><div style="text-align:center"><button class="quiet" data-a="home">Start something else</button></div></div>`:`
  <div class="opts">${appBar()}${seg('mode','Who are you fighting?',[['net','Another device','Both play at once'],['duo','Same device','Pass it back and forth'],['cpu','The computer','On your own']])}
  ${set.mode==='cpu'?seg('level','Pick your opponent',FOES.map((f,i)=>[i,f.n,f.d])):''}
  <div class="names"><label for="na">${set.mode==='duo'?'Player 1':'Your name'}<input id="na" maxlength="14" autocomplete="off" value="${esc(set.a)}" placeholder="${set.mode==='cpu'?'Red':'Player 1'}"></label>${set.mode==='duo'?`<label for="nb">Player 2<input id="nb" maxlength="14" autocomplete="off" value="${esc(set.b)}" placeholder="Player 2"></label>`:net?`<label for="nc">Got a room code?<input id="nc" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Type it here" style="text-transform:uppercase"></label>`:''}</div>
  ${net?'<button class="go" id="jn" data-a="join" style="background:var(--b)" hidden>Join that room</button>':''}
  ${seg('rounds','How many rounds?',[[3,'3'],[5,'5'],[7,'7']])}${seg('secs','Time to describe your attack',[[60,'1 minute'],[120,'2 minutes','For slower typists']])}${seg('music','Music',[[1,'On'],[0,'Off']])}
  <button class="go" data-a="${net?'host':'new'}">${net?'Challenge a friend':'Start the fight'}</button>${net?'<p style="text-align:center;margin-top:-6px">You get a link to send them. They tap it and join.</p>':''}${appLinks()}${store.get('blocked')?.length?'<button class="quiet" data-a="blocked">Blocked players</button>':''}</div>`}`},
lobby(){return `${hero()}${TAP}<div class="stack mid" style="margin-top:16px"><b>Your challenge is ready. Room code:</b><h1 style="letter-spacing:.12em;margin-right:-.12em">${O.code}</h1><p>Send your friend the link. Or have them open ${esc(new URL(SITE).host)} and type in the code.</p>
  <button class="go" data-a="share">${navigator.share?'Send the challenge':'Copy the link'}</button><p id="net" role="status"><b></b></p><button class="quiet" data-a="quit">Close the room</button></div>`},
count(){const p=G.steps[G.s].k==='pick';return `<div class="stack mid" style="padding-top:12vh">${fighter(O.slot,'ready','fight wob')}<h2>${p?'The door is opening':'Get ready to attack'}</h2>
  <div class="big" id="num" style="font-size:110px" role="timer">${Math.max(1,Math.ceil((G.at-srv())/1000))}</div><p>${p?'You both see the same room and the same items. Grab two.':`You have the ${G.picks[O.slot].map(i=>IT[i].n).join(' and the ')}.`}</p></div>`},
held(){return `<div class="stack mid" style="padding-top:12vh">${fighter(O.slot,'ready','fight wob')}<h2>Got them</h2><div class="chips" style="justify-content:center">${G.picks[O.slot].map(i=>`<span class="chip">${pic(IT[i].a)}${IT[i].n}</span>`).join('')}</div><p id="net" role="status">${esc(status())}</p><button class="quiet" data-a="quit">Leave the game</button></div>`},
sent(){return `<div class="stack mid" style="padding-top:12vh">${fighter(O.slot,'win','fight wob')}<h2>Attack launched</h2><p class="said card">${esc(G.texts[O.slot].trim())||'<em>Froze and said nothing.</em>'}</p><p id="net" role="status">${esc(status())}</p><button class="quiet" data-a="quit">Leave the game</button></div>`},
intro(){const p=now(),R=ROOMS[p.room],s=SPELLS[p.spell],f=G.steps[0].p;return `${scene(R.sc)}<div class="stack" style="margin-top:18px">
  ${G.r?score():''}<div><b>Round ${G.r+1} of ${G.rounds}</b><h2>${R.n}</h2><p style="margin-top:6px">${R.d}</p></div>
  <div class="spell pop"><b>${G.duo||G.net?'You both learn':'You learn'} a new spell</b><div class="big">${s.n}</div><p>${s.d}</p></div>
  ${G.net?`<button class="go" data-a="ready" ${mineR().in?'disabled':''}>${mineR().in?'You’re ready':'I’m ready'}</button><p id="net" role="status" style="font-weight:700">${esc(status())}</p>`:`<button class="go" data-a="go">${G.duo?esc(G.names[f])+' goes first: open the door':'Open the door'}</button>`}
  <p>You get 30 seconds to grab two items. You have to use both.${G.r?' Everything from earlier rounds is still in your bag.':''}</p><div style="display:flex;justify-content:space-between">${tuneBtn()}<button class="quiet" data-a="quit">Leave the game</button></div>${G.net?`<div style="text-align:center">${blockBtn()}</div>`:''}</div>`},
gate(){const st=step(),n=esc(G.names[st.p]);return `<div class="stack mid" style="padding-top:9vh">${fighter(st.p,'ready','fight wob')}
  ${st.pass?`<h2>Pass the phone to ${n}</h2>`:`<h2>${G.duo?n+', get':'Get'} ready to attack</h2>`}
  <p>${st.k==='pick'?`Same room, same items. ${n}, you have 30 seconds to grab two. What the other fighter took is a secret.`:`You have ${G.secs===60?'one minute':'two minutes'} to say exactly how you use your things. Be clever. Be terrible.`}</p>
  <button class="go" data-a="go">${st.k==='pick'?'Open the door':'Start the clock'}</button></div>`},
pick(){const{p}=step(),pl=now(),pk=G.picks[p];return `<div style="${me(p)}">${clock(`${G.duo?esc(G.names[p])+': grab':'Grab'} two things`)}${scene(ROOMS[pl.room].sc).replace('class="scene"','class="scene" style="height:clamp(84px,14vh,150px);border-top:4px solid var(--ink)"')}
  <div class="items" style="margin-top:14px">${pl.items.map((i,n)=>`<button class="item pop" style="animation-delay:${n*35}ms" data-a="item" data-i="${i}" aria-pressed="${pk.includes(i)}">${pic(IT[i].a)}<span>${IT[i].n}</span></button>`).join('')}</div>
  ${G.bag[p].length?`<p style="margin-top:14px"><b>Already in your bag:</b> ${list(G.bag[p])}.</p>`:''}
  <div class="foot"><button class="go" id="lock" data-a="end" ${pk.length<2?'disabled':''}>${pk.length<2?'Pick '+(2-pk.length)+(pk.length?' more':''):'Take these two'}</button></div></div>`},
attack(){const{p}=step(),bag=[...G.picks[p],...G.bag[p].filter(i=>!G.picks[p].includes(i)).reverse()];return `<div class="stack" style="gap:8px;${me(p)}">${clock(`${G.duo?esc(G.names[p])+': describe':'Describe'} your attack`,'<button class="go" data-a="end">Attack!</button>')}
  ${G.warned?'<p class="card" role="alert" style="padding:10px 14px"><b>That attack can’t go in.</b> Silly is fine. Swearing, sexual, hateful, cruel or gory isn’t, and no phone numbers or addresses. Change it in time, or it won’t count.</p>':''}
  <textarea id="atk" maxlength="600" aria-label="Your attack" placeholder="I use the ${IT[bag[0]].n} to…">${esc(G.texts[p])}</textarea>
  ${mic?`<button class="chip" id="mic" data-a="mic" style="padding-left:11px;justify-self:start">${micOn?'Stop listening':'Say it out loud instead'}</button>`:''}
  <p style="font-size:15px"><b>Use both new items, or you get 0 for creativity.</b> Tap to drop a name in.${bag.length>4?' Swipe for more.':''}${APP?' Or tap the microphone on the keyboard and say it.':''}</p>
  <div class="row ${bag.length>2?'two':''}">${bag.map((i,n)=>`<button class="chip ${n<2?'new':''}" data-a="add" data-t="${esc(IT[i].n)}">${pic(IT[i].a)}${IT[i].n}</button>`).join('')}</div>
  <div class="row">${[...G.spells].reverse().map(s=>`<button class="chip sp" data-a="add" data-t="${esc(SPELLS[s].n)}" title="${esc(SPELLS[s].d)}">${SPELLS[s].n}</button>`).join('')}</div></div>`},
judging(){return `<div class="stack mid" style="padding-top:14vh"><div style="display:flex">${fighter(0,'ready','fight wob')}${fighter(1,'ready','fight wob')}</div><h2>The judge is deciding</h2><p id="wait">${WAIT[0]}</p></div>`},
stuck(){if(G.err==='broke'&&G.net&&O.slot)return `<div class="stack mid" style="padding-top:10vh"><div style="display:flex">${fighter(0,'shock')}${fighter(1,'shock')}</div><h2>${esc(them())} is out of judged battles</h2>
  <p>Your attacks are safe. ${esc(them())} can get more, or you two can score this round yourselves for free.</p>
  <button class="go" data-a="hand">Score it ourselves</button><button class="quiet" data-a="quit">Leave the game</button></div>`;if(G.err==='broke')return `<div class="stack mid" style="padding-top:10vh"><div style="display:flex">${fighter(0,'shock')}${fighter(1,'shock')}</div><h2>You’re out of judged battles</h2>
  <p>Your attacks are safe. Get more battles for the AI judge, or score this round yourselves for free.</p>
  <button class="go" data-a="shop">Get more battles</button><button class="go" data-a="hand" style="background:var(--b)">Score it ourselves</button><button class="quiet" data-a="quit">Leave the game</button></div>`;return `<div class="stack mid" style="padding-top:10vh"><div style="display:flex">${fighter(0,'shock')}${fighter(1,'shock')}</div><h2>The judge didn’t answer</h2>
  <p>${G.err==='unsafe'?'One of these attacks can’t go to the judge. You can score this round yourselves.':G.err==='stopped'?'This device can’t use the judge because of a report. Write to help@grabtwoandfight.com if that’s a mistake.':G.err==='ai_off'?'The AI judge isn’t switched on for this site yet, so you decide.':G.err==='limit'?'The judge has had too many fights for now. Wait a little, or score this round yourselves.':G.err==='offline'?'This phone lost its connection for a moment.':'Something went wrong on the way to the judge. Your attacks are safe.'}</p>
  <button class="go" data-a="judge">Ask the judge again</button><button class="quiet" data-a="hand">Score it ourselves</button><button class="quiet" data-a="quit">Leave the game</button></div>`},
hand(){return `<div class="stack" style="padding-top:20px"><h2>You are the judge</h2><p>Didn’t use both new items? That’s a 0 for creativity.</p><div class="duel">${[0,1].map(p=>`<section class="side" style="${me(p)}"><header><h3>${esc(G.names[p])}</h3></header><div><p class="said">${said(G,p)}</p>${[['c','Creative'],['d','Deadly']].map(([k,t])=>`<label for="h${k}${p}"><b>${t}: <output id="o${k}${p}">5</output></b><input type="range" id="h${k}${p}" min="0" max="10" value="5"></label>`).join('')}</div></section>`).join('')}</div><button class="go" data-a="scored">Give the scores</button></div>`},
result(){const l=G.log[G.r],w=l.win,last=G.r+1>=G.rounds;return `<div class="stack" style="padding-top:18px"><div class="mid stack" style="gap:12px"><h2>${w<0?'Dead even!':esc(G.names[w])+' wins'+' the round'}</h2><div class="art">${art(l,G.r)}</div>
  <button class="quiet" data-a="pic">${canShare()?'Send this picture':'Save this picture'}</button></div>
  ${l.story?`<div class="card"><p id="story" style="font-size:19px;font-weight:500">${esc(l.story)}</p>${tts?`<button class="quiet" data-a="speak" style="padding-left:0">${speaking?'Stop reading':'Read it out loud'}</button>`:''}</div>`:''}
  <div class="duel">${[0,1].map(p=>`<section class="side" style="${me(p)}"><header><h3>${esc(G.names[p])}</h3><b class="big" style="font-size:24px">${l.sc[p].c+l.sc[p].d}</b></header><div>
   <div class="chips">${l.picks[p].map(i=>`<span class="chip">${pic(IT[i].a)}${IT[i].n}</span>`).join('')}</div><p class="said">${said(l,p)}</p>
   ${[['Creative',l.sc[p].c],['Deadly',l.sc[p].d]].map(([t,n])=>`<div class="meter">${t}<span><i style="width:${n*10}%"></i></span>${n}</div>`).join('')}${l.sc[p].miss?.length?`<p style="font-weight:700">Zero for creativity: never used the ${l.sc[p].miss.filter(i=>IT[i]).map(i=>IT[i].n).join(' or the ')}.</p>`:''}${l.sc[p].why?`<p class="why">${esc(l.sc[p].why)}</p>`:''}</div></section>`).join('')}</div>
  ${score()}<button class="go" data-a="next">${last?'See who won it all':'Next room'}</button><div style="text-align:center">${tuneBtn()}${reportBtn(G.r)}${blockBtn()}</div></div>`},
final(){const d=G.wins[0]-G.wins[1]||G.pts[0]-G.pts[1],w=d>0?0:d<0?1:-1;
  const best=G.log.flatMap((l,r)=>[0,1].map(p=>({p,r,l,t:l.sc[p].c+l.sc[p].d}))).sort((a,b)=>b.t-a.t)[0];
  return `<div class="stack" style="padding-top:22px"><div class="mid stack" style="gap:6px"><div style="display:flex">${[0,1].map(p=>fighter(p,w<0||w===p?'win':'ko',w===p?'fight wob':'fight')).join('')}</div>
  <h1 style="font-size:clamp(34px,10vw,58px)">${w<0?'It’s a draw':esc(G.names[w])+' wins!'}</h1></div>${score()}<p style="text-align:center">Total points: ${G.pts[0]} to ${G.pts[1]}</p>
  <section class="side" style="${me(best.p)}"><header><h3>Best attack of the game</h3><b class="big" style="font-size:24px">${best.t}</b></header><div><p class="said" style="font-size:19px;font-weight:500">${said(best.l,best.p)}</p><p>${esc(G.names[best.p])}, round ${best.r+1}, ${ROOMS[best.l.room].n.replace(/^The/,'the')}</p></div></section>
  ${G.net&&O.slot?`<p style="text-align:center"><b>${esc(them())} can start another game from their phone.</b></p>`:'<button class="go" data-a="again">Fight again</button>'}<div style="text-align:center"><button class="quiet" data-a="quit">Change the setup</button></div>
  <h3>Every battle</h3><div class="log">${G.log.map((l,r)=>`<div class="card"><h3>${r+1}. ${ROOMS[l.room].n}</h3><div class="art">${art(l,r)}</div>${l.story?`<p>${esc(l.story)}</p>`:''}${[0,1].map(p=>`<p class="said"><b>${esc(G.names[p])}, ${l.sc[p].c+l.sc[p].d}:</b> ${said(l,p)}</p>`).join('')}${reportBtn(r)}</div>`).join('')}</div>${G.net?`<div style="text-align:center">${blockBtn()}</div>`:''}</div>`}
};
// the picture file is made as soon as the round ends, so sending it is instant
const canShare=()=>{try{return!!navigator.canShare?.({files:[new File(['x'],'x.png',{type:'image/png'})]})}catch{return false}};
// The painted picture takes a few seconds, so the comic shows first and the painting takes its place. If there is none, the comic stays.
const paints={};
function paint(l){
  const p=l.pid;if(!p)return{};if(paints[p])return paints[p];const o=paints[p]={wait:1};
  const show=()=>{o.wait=0;document.querySelectorAll(`[data-pid="${p}"]`).forEach(e=>{const r=+e.dataset.r;if(G?.log[r]===l)e.parentNode.innerHTML=art(l,r)})};
  // a phone that dims or drops its connection for a moment loses the picture on its way, so keep asking
  let n=0,busy=0,t=0;
  o.ask=async()=>{if(busy||!o.wait)return;busy=1;clearTimeout(t);n++;let none=0;
    try{const r=await fetch('/api/paint?id='+p,{signal:AbortSignal.timeout?.(45000)});none=r.status===404;
      if(r.ok){const b=await r.blob(),url=URL.createObjectURL(b),i=new Image();i.src=url;await i.decode();o.blob=b;o.url=url}}catch{}
    busy=0;if(o.url||none||n>=10)show();else if(!document.hidden)t=setTimeout(o.ask,Math.min(6000,800*n))};
  o.ask();
  return o}
function art(l,r){const o=paint(l),d=`data-pid="${l.pid||''}" data-r="${r}"`;
  return o.url?`<img class="comic pop" ${d} src="${o.url}" alt="Painting of the battle: ${esc(l.story)}">`:`<div class="${o.wait?'':'still'}" ${d}>${comicSvg(l,r+1,G.names)}${o.wait?'<p class="wob" role="status">The artist is painting this…</p>':''}</div>`}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)for(const k in paints)paints[k].ask?.()});
addEventListener('online',()=>{for(const k in paints)paints[k].ask?.()});
let shot={};
const snap=()=>{const r=G.r,l=G.log[r];if(shot.l!==l)shot={l,p:comicPng(l,r+1,G.names).then(b=>shot.l===l&&(shot.f=new File([b],`grab-two-and-fight-round-${r+1}.png`,{type:'image/png'})))};return shot.p};
let shown='';
function draw(){
  const ph=panel||(G?G.phase:O?'lobby':splash?'splash':'title');if(ph!=='splash')splash=false;if(ph!=='title')shop.added=0;
  document.body.style.setProperty('--bg',G&&ph!=='final'?ROOMS[now().room].bg:'#ffcf33');
  app.innerHTML=V[ph]();
  const k=ph+(G?G.r+'-'+G.s:'');if(k!==shown){scrollTo(0,0);shown=k;note=''}
  if(G||O)save();
  music.sync();hint();refresh();if(ph==='result')snap().catch(()=>{});
}
setInterval(()=>{const w=$('#wait');if(w)w.textContent=WAIT[(WAIT.indexOf(w.textContent)+1)%WAIT.length]},2600);

const unread=()=>{if(G?.phase==='checking'||G?.phase==='unread'){G.phase='attack';G.left=30000;G.deadline=Date.now()+G.left}}; // reloaded while an attack was being read
function wake(){ // after a reload or "Continue"
  run++;cpuJob=null;
  unread();if(G.phase==='pick'||G.phase==='attack')G.deadline=Date.now()+(G.left||30000);
  if(cpu()&&!G.cpu&&!['result','final'].includes(G.phase))cpuGo();
  if(G.phase==='judging')judge();else draw();
}
function insert(t){const e=$('#atk');if(!e)return;const a=e.selectionStart,b=e.selectionEnd,pre=e.value.slice(0,a);
  const s=(pre&&!/\s$/.test(pre)?' ':'')+t+' ';e.setRangeText(s,a,b,'end');typed(e)}
const typed=e=>{G.texts[step().p]=e.value.slice(0,600);save()};
const A={
  set(b){const{k,v}=b.dataset;set[k]=k==='mode'?v:+v;store.set('set',set);draw();$(`[data-k="${k}"][data-v="${v}"]`)?.focus()},
  new(){if(nameFine())gate(newGame)},
  recheck(){checkAttack(step().p)},
  report(b){const r=+b.dataset.r,l=G.log[r];rep={r,l,names:[...G.names],why:'',note:'',net:G.net&&O&&1,them:G.net&&O?them():'',room:O?.code,slot:O?.slot};panel='report';draw()},
  why(b){rep.why=b.dataset.k;draw();$(`[data-k="${rep.why}"]`)?.focus()},
  async sendreport(){const x=rep,l=x.l;x.busy=1;x.err='';draw();
    try{x.sent=(await post('safe',{a:'report',why:x.why,note:x.note,names:x.names,texts:l.texts,story:l.story,remarks:l.sc.map(s=>s.why||''),place:l.room,pid:l.pid,room:x.room,slot:x.slot})).id}
    catch(e){x.err=e?.code==='offline'?'No connection. Try again in a moment.':e?.code==='limit'?'That’s a lot of reports for now. Write to help@grabtwoandfight.com instead.':'That didn’t send. Try again, or write to help@grabtwoandfight.com.'}
    x.busy=0;if(panel==='report'&&rep===x){draw();if(x.sent)scrollTo(0,0)}},
  block(){if(!O){panel='';return draw()}foe={code:O.code,slot:O.slot,key:O.key,name:them()};panel='block';draw()},
  async blockyes(){const f=foe;f.busy=1;f.err='';draw();
    try{const j=await post('room',{a:'block',code:f.code,slot:f.slot,key:f.key});if(j.id)store.set('blocked',[...(store.get('blocked')||[]).filter(x=>x.id!==j.id),{id:j.id,name:f.name}]);
      panel='';if(O?.code===f.code)A.quit();note=`${f.name} is blocked.`;shown='title';draw()}
    catch(e){f.busy=0;if(e?.code==='gone'||e?.code==='full')f.err='That game is over, so there is nobody to block.';else f.err='That didn’t work. Try again in a moment.';if(panel==='block')draw()}},
  blocked(){blockedNote='';panel='blocked';draw()},
  async unblock(b){blockedNote='';try{await post('safe',{a:'unblock',id:b.dataset.id});store.set('blocked',(store.get('blocked')||[]).filter(x=>x.id!==b.dataset.id))}catch{blockedNote='That didn’t work. Try again in a moment.'}draw()},
  ask(){after=null;panel='ask';draw()},shop:openShop,page(b){APP?APP.post('page',b.dataset.p):open('/'+b.dataset.p+'.html')},
  buy(b){if(APP){shop.want=b.dataset.id;return APP.post('buy',shop.want)}
    shopTry(async()=>{const j=await post('shop',{a:'buy',pack:b.dataset.id,room:O?.code});save();location.href=j.url;await new Promise(r=>setTimeout(r,8000))})},
  back(){shop.note='';shop.sent=false;panel='back';draw();$('#em').focus()},
  code(){const email=shop.email=$('#em').value.trim();shopTry(async()=>{await post('shop',{a:'code',email});shopChanged({sent:true,note:'If battles were bought with that email, a code is on its way. It can take a minute.'})})},
  move(){const email=shop.email=$('#em').value.trim(),code=$('#cd').value;shopTry(async()=>{const j=await post('shop',{a:'move',email,code});panel='shop';shopChanged({left:j.left,sent:false,note:j.moved?`${battles(j.moved)} moved here.`:'There were no battles left to move.'})})},
  shut(){panel='';after=null;if(G?.phase==='stuck'&&G.err==='broke'&&aiReady())return judge();draw()},
  aiyes(){store.set('ai',1);const f=after;panel='';after=null;draw();f?.()},
  aino(){store.set('ai',0);const f=after;panel='';after=null;draw();f?.()},
  again(){if(!G.net)return gate(newGame);if(shop.on&&shop.left<1)return openShop();post('room',{a:'again',code:O.code,slot:0,key:O.key,plan:makePlan(),secs:G.secs}).then(j=>{if(O){O.next=j.meta;netTick();sync()}}).catch(()=>{})},
  host(b){if(nameFine())gate(()=>{b.disabled=true;post('room',{a:'new',name:set.a,plan:makePlan(),secs:set.secs}).then(openRoom).catch(oops)},'host')},
  join(b){const c=$('#nc')?.value||new URLSearchParams(location.search).get('room')||'';if(nameFine())gate(()=>{b.disabled=true;post('room',{a:'join',code:c,name:set.a}).then(openRoom).catch(oops)},'join')},
  home(){history.replaceState(null,'','/');draw()},
  share(b){const url=SITE+'/?room='+O.code;if(navigator.share)navigator.share({title:'Grab Two and Fight!',text:'I challenge you to a game of Grab Two and Fight! Room '+O.code,url}).catch(()=>{});else navigator.clipboard.writeText(url).then(()=>b.textContent='Link copied').catch(()=>b.textContent=url)},
  ready(b){mineR().in=srv();b.disabled=true;b.textContent='You’re ready';tell();netTick()},
  resume(){G=store.get('game');G?wake():draw()},
  tap(){},
  enter(){splash=false;draw()},
  tune(b){set.music=set.music?0:1;store.set('set',set);music.wake();music.sync();b.textContent='Turn music '+(set.music?'off':'on')},
  quit(){run++;if(O){O=null;G=null;clearTimeout(timer);store.set('net',null);history.replaceState(null,'','/');return draw()}save();const keep=G&&G.phase!=='final'?G:null;G=null;draw();store.set('game',keep);draw()},
  go(){go()},end:endStep,judge,
  item(b){const pk=G.picks[step().p],i=b.dataset.i,at=pk.indexOf(i);if(at>=0)pk.splice(at,1);else{if(pk.length>1)pk.shift();pk.push(i)}
    for(const e of app.querySelectorAll('.item'))e.setAttribute('aria-pressed',pk.includes(e.dataset.i));
    const l=$('#lock');l.disabled=pk.length<2;l.textContent=pk.length<2?'Pick '+(2-pk.length)+(pk.length?' more':''):'Take these two';save()},
  add(b){insert(b.dataset.t)},
  mic(){micOn?mic.stop().catch(()=>{}):mic.start().catch(e=>{if(e?.code==='not_granted'){mic=null;$('#mic')?.remove()}})},
  async pic(b){
    const big=paints[G.log[G.r].pid]?.blob;if(!big&&!shot.f)await snap().catch(()=>{});
    const f=big?new File([big],`grab-two-and-fight-round-${G.r+1}.${big.type.split('/')[1].replace('jpeg','jpg')}`,{type:big.type}):shot.f;if(!f)return void(b.textContent='The picture didn’t work this time');
    if(canShare())return navigator.share({files:[f]}).catch(()=>{});
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)},
  hand(){if(G.net)G.texts[1-O.slot]=String(theirs().text||'');G.phase='hand';draw()},
  scored(){const sc=[0,1].map(p=>({c:+$('#hc'+p).value,d:+$('#hd'+p).value,why:''}));G.net?netJudge('score',sc):finish(sc,'')},
  next(){if(speaking)tts.stop();if(++G.r<G.rounds)startRound();else{G.r--;G.phase='final';draw()}if(G.net)netTick()},
  speak(){speaking?tts.stop():tts.speak(G.log[G.r].story).catch(e=>{if(e?.code==='not_granted'){tts=null;$('[data-a=speak]')?.remove()}})}
};
app.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled)return;A[b.dataset.a](b);music.wake();music.sync();hint()});
// any first touch or key starts the music, not only a button
for(const e of['touchend','click','keydown'])document.addEventListener(e,()=>music.touch(),{passive:true,capture:true});
app.addEventListener('pointerdown',e=>{if(e.target.closest('[data-a=add],[data-a=mic]')&&document.activeElement?.id==='atk')e.preventDefault()});
app.addEventListener('mousedown',e=>{if(e.target.closest('[data-a=add],[data-a=mic]'))e.preventDefault()});
app.addEventListener('input',e=>{const t=e.target;
  if(t.id==='atk')typed(t);else if(t.id==='rn')rep.note=t.value;else if(t.id==='nc'){$('#jn').hidden=t.value.trim().length<4}else if(t.id==='na'||t.id==='nb'){set[t.id[1]]=t.value;store.set('set',set)}
  else if(t.type==='range')$('#o'+t.id.slice(1)).textContent=t.value});

// the browser's own voice and dictation, where it has them
const oops=e=>{note={gone:'There is no room with that code. Check it and try again.',full:'Two people are already in that room.',stopped:'This device can’t use rooms because of a report. Write to help@grabtwoandfight.com if that’s a mistake.',offline:'No connection. Try again in a moment.'}[e?.code]||'That didn’t work. Try again.';shown='title';draw()};
if('speechSynthesis'in window)tts={stop(){speechSynthesis.cancel()},speak(t){const u=new SpeechSynthesisUtterance(t),on=v=>{speaking=v;music.sync();const b=$('[data-a=speak]');if(b)b.textContent=v?'Stop reading':'Read it out loud'};u.rate=1.05;u.onstart=()=>on(true);u.onend=u.onerror=()=>on(false);speechSynthesis.cancel();speechSynthesis.speak(u);return Promise.resolve()}};
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SR){const rec=new SR();rec.continuous=true;rec.lang=navigator.language||'en-US';
  const on=v=>{micOn=v;music.sync();const b=$('#mic');if(b)b.textContent=v?'Stop listening':'Say it out loud instead'};
  rec.onstart=()=>on(true);rec.onend=()=>on(false);
  rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal&&G?.phase==='attack')insert(e.results[i][0].transcript.trim())};
  rec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){mic=null;$('#mic')?.remove()}};
  mic={start:async()=>rec.start(),stop:async()=>rec.stop()}}

count();
{ // back from paying
  const q=new URLSearchParams(location.search),id=q.get('paid');
  if(id||q.get('shop')){const code=q.get('room'),old=store.get('game');history.replaceState(null,'',code?'?room='+code:'/');splash=false;
    if(!code&&old?.phase==='stuck')G=old; // straight back to the round that was waiting for the judge
    panel='shop';
    if(id)shopTry(async()=>{for(let i=0;;i++){const j=await post('shop',{a:'paid',id});
      if(j.added){shopChanged({left:j.left});return bought(j.added)}if(i>4)return shopChanged({left:j.left,note:'Your payment is still going through. The battles arrive as soon as it does.'});await new Promise(r=>setTimeout(r,1500))}},'We couldn’t check your payment just now. If you paid, the battles will still arrive.')}}
addEventListener('pageshow',e=>{if(e.persisted){shopChanged({busy:false});count()}}); // the Back button from the payment page
// pick up a two-phone game after a reload
{const n=store.get('net'),c=new URLSearchParams(location.search).get('room');
  if(n?.O&&(!c||c.toUpperCase()===n.O.code)){O=n.O;O.asking=0;G=n.G;history.replaceState(null,'','?room='+O.code);
    unread();if(G?.phase==='count')G.at||=srv()+3000;draw();sync()}
  else draw()}

// A page left open from before an update would play by the old rules. Between fights it quietly loads the new one; the game carries on where it was.
const stamp=()=>fetch('/app.js',{method:'HEAD',cache:'no-store'}).then(r=>r.ok&&r.headers.get('etag')).catch(()=>0);
let made=0;stamp().then(v=>made=v);
const idle=()=>!document.hidden&&!panel&&(G?G.net&&G.phase==='final':!document.activeElement?.matches('input'));
async function renew(){if(!made||!idle())return;const v=await stamp();if(v&&v!==made&&idle())location.reload()}
document.addEventListener('visibilitychange',renew);setInterval(renew,60000);
