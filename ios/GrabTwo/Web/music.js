/* ---------- music ----------
   The title screen and every room have their own battle tune, played live by the page. A tune: root note, scale, speed, steps in a bar, lead and backing
   instrument, chords for part A and B, melody A and B (steps of the scale, "." rest, "-" hold), the groove under it, and
   optionally its own backing line and extra percussion. Groove lines have two letters per step: bass (r root, f fifth, o octave),
   backing (x chord, 1-4 single notes), two drum lines (k kick, s snare, r soft snare, h hat, t tom, c clank). */
const SC={maj:[0,2,4,5,7,9,11],min:[0,2,3,5,7,8,10],har:[0,2,3,5,7,8,11],dor:[0,2,3,5,7,9,10],lyd:[0,2,4,6,7,9,11],mix:[0,2,4,5,7,9,10],phr:[0,1,4,5,7,8,10]};
const INS={ // w: waves [shape, pitch ratio, level]; a attack; d ring-out time (or held when 0); f filter; v vibrato; o octave shift; g level
 whistle:{w:[['sine',1,1],['sine',2,.1]],a:.04,d:0,v:9,o:12,g:.55},flute:{w:[['triangle',1,1],['sine',2,.25]],a:.03,d:0,v:5,o:0,g:.75},
 bell:{w:[['sine',1,1],['sine',3,.3],['sine',5.4,.1]],a:.003,d:1.6,o:12,g:.55},box:{w:[['sine',1,1],['sine',4,.35]],a:.002,d:.9,o:0,g:.6},
 pluck:{w:[['sawtooth',1,.6],['square',2,.2]],a:.002,d:.45,f:3200,o:0,g:.5},marimba:{w:[['sine',1,1],['sine',4,.2]],a:.002,d:.35,o:0,g:.95},
 organ:{w:[['sine',1,1],['sine',2,.6],['sine',3,.35],['square',1,.08]],a:.01,d:0,v:7,o:0,g:.42},reed:{w:[['sawtooth',1,.5],['sawtooth',1.006,.5]],a:.02,d:0,f:2200,v:5,o:0,g:.42},
 brass:{w:[['sawtooth',1,.7],['triangle',1,.5]],a:.03,d:0,f:1300,o:0,g:.62},guitar:{w:[['sawtooth',1,.6],['square',1.005,.4],['sawtooth',1.498,.25]],a:.004,d:0,f:2600,o:12,g:.34},
 chip:{w:[['square',1,1]],a:.002,d:0,o:0,g:.24},ghost:{w:[['sine',1,1],['triangle',1.003,.4]],a:.09,d:0,v:28,o:12,g:.5},
 pad:{w:[['triangle',1,.7],['triangle',1.007,.7]],a:.25,d:0,f:1200,o:0,g:.5},pizz:{w:[['triangle',1,1],['sine',2,.3]],a:.002,d:.2,o:0,g:.9},bass:{w:[['triangle',1,1],['sine',1,.6]],a:.006,d:0,f:700,o:0,g:.9}};
const GROOVES={
 gallop:['r.rrr.rrr.rrr.rr','x.....x.....x...','k.....k.k.....k.','h.hhs.hhh.hhs.hh'],
 rock:['r.r.r.r.r.r.f.o.','x..x..x...x.x...','k..k..k.k.k...k.','h.h.s.h.h.h.s.hs'],
 march:['r...f...r...f.r.','..x...x...x...x.','k...k...k...k.k.','r.rrs.r.r.rrs.rr'],
 war:['r..r..r.r..r..f.','x.....x...x...x.','k..t..t.k.t.t.tt','h.h.s.h.h.h.s.s.'],
 dance:['r.o.r.o.r.o.r.o.','..x...x...x...xx','k...k...k...k...','..h.s.hh..h.s.hh'],
 jig:['r...r.r...f.','..x.x...x.x.','k...k.k...t.','h.h.h.s.h.hh']};
const TUNES={
title:[60,'maj',166,8,'brass','pluck',[0,4,5,4],[3,4,0,4],'0 . 4 . 7 7 . 4 6 . 4 . 8 8 . 6 7 . 5 . 9 9 . 7 8 . 6 4 6 8 . .','10 . 10 9 7 . 5 . 11 . 11 10 8 . 6 . 9 . 7 4 7 . 9 . 8 8 . 8 11 . . .','gallop'],
kitchen:[60,'maj',168,8,'marimba','pluck',[0,5,1,4],[3,4,2,5],'4 . 2 4 . 5 4 2 7 . 5 4 . 2 4 . 3 . 5 3 . 1 3 5 6 . 4 6 . 8 6 .','5 . 7 5 . 3 5 7 8 . 6 4 . 6 8 . 9 . 6 4 . 2 4 6 7 . 5 2 . 4 5 .','dance','','....c.......c.c.'],
garage:[52,'mix',152,8,'guitar','brass',[0,3,0,4],[0,3,0,4],'0 . 0 2 3 2 0 . 3 . 5 3 . 2 0 . 0 . 0 2 4 2 0 . 4 . 6 4 3 2 1 .','7 . 6 4 . 4 6 . 5 . 7 5 3 . 5 . 4 . 2 0 . 2 4 . 6 . 4 1 . 1 -1 .','rock'],
circus:[60,'maj',188,8,'organ','brass',[0,0,3,4],[5,1,4,0],'7 6 7 5 4 . 2 . 4 3 4 2 0 . 4 . 3 4 5 6 7 . 5 . 8 7 6 5 4 . 6 .','7 . 9 . 7 5 . . 8 . 5 . 3 1 . . 6 7 8 6 4 . 8 . 7 4 2 4 7 . . .','march'],
dungeon:[57,'har',152,8,'organ','brass',[0,5,3,4],[0,0,3,4],'0 0 4 3 2 3 4 . 5 . 4 5 7 . 5 . 3 3 5 4 3 . 5 7 4 . 6 4 8 . 6 .','7 7 . 8 7 6 7 . 4 4 . 5 4 3 2 . 5 5 . 7 5 . 3 . 4 . 6 . 8 7 6 .','gallop','','....c.......c...'],
pirate:[62,'dor',188,6,'reed','pluck',[0,6,0,4],[2,6,3,4],'0 . 4 4 . 3 6 . 4 3 . 1 0 . 2 4 . 7 8 6 4 4 . .','9 . 9 8 7 6 8 . 6 3 . 6 7 . 5 3 4 5 4 . 6 8 . .','jig'],
versailles:[62,'har',160,8,'pluck','pluck',[0,3,4,0],[5,1,4,0],'7 8 7 6 7 4 2 4 5 7 5 4 3 . 5 . 6 8 6 5 4 . 6 . 7 4 2 4 0 . . .','9 . 7 9 8 7 5 . 8 . 5 8 7 5 3 . 6 . 4 6 8 . 6 . 7 6 7 4 7 . . .','march','1.2.3.2.1.2.3.4.'],
ice:[57,'min',160,8,'bell','pluck',[0,5,2,6],[3,5,6,4],'7 . 9 7 4 . 7 . 9 . 12 9 7 . 5 . 9 . 11 9 6 . 4 . 8 . 10 8 6 . 8 .','10 . 7 10 12 . 10 . 9 . 7 9 12 . 9 . 8 . 10 8 13 . 10 . 11 . 8 6 4 . 6 .','dance','1.2.3.4.3.2.3.4.'],
lab:[60,'har',168,8,'ghost','chip',[0,0,3,4],[5,4,3,4],'0 . 4 . 7 . 6 4 7 . 6 4 2 . 4 . 3 . 5 7 8 7 5 . 6 . 4 6 8 . 6 .','9 . 7 5 9 . 7 . 8 . 6 4 8 . 6 . 7 . 5 3 7 . 5 . 4 6 8 6 4 6 8 .','rock','1.2.3.2.1.2.3.4.','c.....c.........'],
moon:[57,'min',166,8,'ghost','chip',[0,5,2,6],[3,0,5,4],'7 . 7 8 9 . 7 . 9 . 9 8 7 . 5 . 6 . 8 9 11 . 9 . 8 . 6 8 10 . 8 .','10 . 10 9 7 . 5 . 11 . 9 7 9 . 7 . 9 . 7 5 7 9 12 . 11 . 8 . 6 . 8 .','dance','1.3.2.4.1.3.2.4.'],
bathroom:[48,'har',148,8,'brass','pizz',[0,0,3,4],[0,0,3,4],'0 . 0 . 2 . 0 . 4 . 4 . 3 2 . . 3 . 3 . 5 . 3 . 4 . 1 . -1 . . .','7 6 7 4 2 . 4 . 7 6 7 4 2 . . . 5 4 5 3 0 . 3 . 4 . 6 . 8 . . .','war'],
classroom:[65,'maj',172,8,'flute','pizz',[0,3,4,0],[5,3,1,4],'0 . 2 . 4 . 2 4 5 . 3 . 5 . . . 6 5 4 . 1 . 4 . 2 4 2 . 0 . . .','7 . 5 . 7 . 9 . 7 . 5 3 5 . . . 8 7 5 . 3 . 5 . 6 . 4 . 6 8 . .','march'],
toys:[67,'maj',176,8,'box','pizz',[0,5,1,4],[3,0,1,4],'7 . 4 7 9 . 7 . 9 . 7 5 7 . 5 . 8 . 5 8 10 . 8 . 6 8 6 4 6 . 8 .','10 . 7 10 12 . 10 . 9 . 7 9 11 . 9 . 8 10 8 5 8 . 5 . 6 . 8 . 11 . 8 .','dance'],
attic:[60,'maj',172,8,'brass','pluck',[0,5,1,4],[3,3,0,4],'2 . 4 2 . 4 7 . 5 . 7 5 . 2 0 . 3 . 5 3 . 5 8 . 6 . 4 3 . 1 . .','7 . 5 7 . 10 7 . 5 . 3 5 . 7 5 . 4 . 2 4 . 7 4 . 6 . 8 6 . 4 . .','dance'],
west:[62,'dor',170,8,'whistle','guitar',[0,6,3,0],[2,6,5,4],'0 . 0 4 4 . 3 . 1 . 1 3 6 . 3 . 5 . 5 3 5 . 7 . 4 . 2 4 0 . . .','9 . 9 6 9 . 11 . 8 . 8 6 8 . 10 . 7 . 9 7 5 . 7 . 8 . 6 . 4 . 6 .','gallop'],
concert:[52,'min',172,8,'guitar','brass',[0,5,2,6],[3,5,6,0],'0 0 . 0 2 . 4 . 5 5 . 5 7 . 9 . 4 4 . 4 6 . 4 . 3 . 1 . 3 4 3 .','7 - . 7 5 . 3 . 9 - . 9 7 . 5 . 8 - . 8 10 . 8 . 7 . 4 . 7 . . .','rock'],
tomb:[62,'phr',154,8,'reed','brass',[0,0,1,0],[3,0,1,0],'0 1 2 1 0 . 4 . 4 5 4 2 0 . 2 . 5 . 3 1 3 . 5 . 4 3 2 1 0 . 0 .','7 . 8 7 5 . 3 . 4 . 5 4 2 . 0 . 1 3 5 8 . 5 3 . 2 . 1 . 0 . 4 .','war'],
submarine:[55,'min',158,8,'guitar','brass',[0,0,3,4],[5,3,0,4],'7 7 . 4 7 . 9 . 7 . 4 2 4 . 2 . 3 3 . 5 7 . 5 . 4 . 6 4 8 . 6 .','9 9 . 7 5 . 7 . 10 10 . 7 5 . 7 . 11 . 9 7 4 . 7 . 8 . 6 . 4 6 8 .','rock','','c.......c.......'],
dinoparty:[55,'maj',160,8,'brass','marimba',[0,3,0,4],[3,0,4,0],'0 . 4 . 4 5 4 . 3 . 5 . 7 . 5 . 4 . 2 4 . 2 0 . 1 . 4 . 6 . . .','7 7 . 5 3 . 5 . 4 4 . 2 0 . 2 . 6 6 . 4 8 . 6 . 7 . 4 . 7 . . .','war'],
videogame:[69,'min',176,8,'chip','chip',[5,6,0,0],[3,6,2,4],'5 7 9 7 5 . 9 . 8 6 3 6 8 . 10 . 7 9 11 9 7 . 4 . 7 . 9 . 11 . . .','7 . 5 7 10 . 7 . 8 . 6 8 10 . 8 . 9 . 6 9 11 . 9 . 8 6 4 6 8 . . .','dance','1234123412341234'],
candy:[67,'maj',176,8,'marimba','pizz',[0,2,3,4],[5,2,3,0],'7 . 9 7 4 . 7 . 6 . 9 6 4 . 2 . 5 . 7 5 3 . 5 . 6 . 8 6 4 . . .','9 7 5 7 9 . 12 . 11 9 6 9 11 . . . 10 7 5 7 10 . 7 . 9 7 4 2 0 . . .','rock']};
const deg=(sc,d)=>{const s=SC[sc],n=s.length;return s[(d%n+n)%n]+12*Math.floor(d/n)};
const parsed={};
const tune=k=>parsed[k]||(parsed[k]=(([root,sc,bpm,n,lead,back,ca,cb,ma,mb,groove,comp,perc])=>{const[b,c,d1,d2]=GROOVES[groove];
  return{root,sc,bpm,n,lead,back,c:[ca,ca,cb,ca],m:[ma,ma,mb,ma].map(s=>s.split(' ')),bass:b,comp:comp||c,d:[d1,d2,perc].filter(Boolean)}})(TUNES[k]));
function voice(ctx,out,name,midi,t,dur,vol){
  const I=INS[name],g=ctx.createGain(),f0=440*2**((midi+I.o-69)/12),peak=vol*I.g,end=I.d?t+I.d:t+dur+.08;
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(peak,t+I.a);
  if(I.d)g.gain.exponentialRampToValueAtTime(.0001,end);else{g.gain.setTargetAtTime(peak*.7,t+I.a,.15);g.gain.setTargetAtTime(.0001,Math.max(t+I.a,t+dur-.03),.025)}
  let to=g;if(I.f){to=ctx.createBiquadFilter();to.type='lowpass';to.frequency.value=I.f;to.connect(g)}
  let lfo;if(I.v){lfo=ctx.createOscillator();const lg=ctx.createGain();lfo.frequency.value=5.5;lg.gain.value=I.v;lfo.connect(lg);lfo.start(t);lfo.stop(end);lfo.g=lg}
  for(const[type,r,l]of I.w){const o=ctx.createOscillator(),og=ctx.createGain();o.type=type;o.frequency.value=f0*r;og.gain.value=l;if(lfo)lfo.g.connect(o.detune);o.connect(og).connect(to);o.start(t);o.stop(end)}
  g.connect(out);
}
function drum(ctx,out,c,t){
  const g=ctx.createGain();g.connect(out);const env=(v,d)=>{g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d)};
  if(c==='k'||c==='t'){const o=ctx.createOscillator(),k=c==='k';o.frequency.setValueAtTime(k?140:220,t);o.frequency.exponentialRampToValueAtTime(k?45:110,t+.12);env(k?.5:.3,k?.2:.24);o.connect(g);o.start(t);o.stop(t+.26)}
  else if(c==='c'){env(.05,.3);for(const f of[812,1277,2033]){const o=ctx.createOscillator();o.type='square';o.frequency.value=f;o.connect(g);o.start(t);o.stop(t+.32)}}
  else{if(!ctx.nz){const b=ctx.nz=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}
    const s=ctx.createBufferSource(),f=ctx.createBiquadFilter();s.buffer=ctx.nz;f.type='highpass';f.frequency.value=c==='h'?7000:c==='C'?4500:1400;const[v,d]={h:[.07,.05],s:[.24,.14],r:[.08,.08],C:[.17,.95]}[c];env(v,d);s.connect(f).connect(g);s.start(t);s.stop(t+d+.05)}
}
function playStep(ctx,out,T,pos,t,len){ // one step of the tune: part A, A, B, A, four bars each
  const i=pos%T.n,bar=Math.floor(pos/T.n)%16,part=bar>>2,ch=T.c[part][bar%4],m=T.m[part],mi=(bar%4)*T.n+i,low=T.root%12;
  const v=m[mi];if(v!=='.'&&v!=='-'){let h=1;while(m[mi+h]==='-')h++;const nt=T.root+deg(T.sc,+v);voice(ctx,out,T.lead,nt,t,h*len*.85,.32);
    if(part>1)voice(ctx,out,T.lead==='brass'?'organ':'brass',nt>70?nt-12:nt,t,h*len*.7,.16)} // the brass joins in halfway
  if(i===0&&bar%4===0)drum(ctx,out,'C',t);
  const base=(low>6?48:60)+low-(ch>3?12:0),fill=bar%4===3&&i>=T.n/2; // a drum fill ends every fourth bar
  for(const q of[0,1]){
    const u=t+q*len/2,k=i*2+q,b=T.bass[k],c=T.comp[k];
    if(b!=='.')voice(ctx,out,'bass',(low>7?24:36)+low+deg(T.sc,ch+(b==='f'?4:0))+(b==='o'?12:0),u,len*.45,.4);
    if(c==='x')for(const x of[0,2,4])voice(ctx,out,T.back,base+deg(T.sc,ch+x),u,len*.45,.1);
    else if(c!=='.')voice(ctx,out,T.back,base+deg(T.sc,ch+[0,2,4,7][c-1]),u,len*.45,.14);
    if(fill)drum(ctx,out,i<T.n*3/4?'s':'t',u);
    else for(const d of T.d)if(d[k]!=='.')drum(ctx,out,d[k],u);
  }
}
const LEVEL={}; // evens out loudness
export const music={ctx:null,state:()=>({}), // app.js replaces state(): {on, room, vol, hurry}
  key:null,bus:null,pos:0,t:0,changed(){}, // app.js hears here when the sound starts or stops
  open(){const c=new(window.AudioContext||window.webkitAudioContext)(),k=c.createDynamicsCompressor();c.onstatechange=()=>this.changed();
    this.vol=c.createGain();this.vol.gain.value=.5;this.vol.connect(k).connect(c.destination);this.ctx=c;this.born=Date.now();this.beat=0},
  // A phone cuts the sound when you leave the page, and may say "running" afterwards while staying silent. A clock that moves is the only proof.
  clock:0,beat:0,born:0,was:false,
  live(){return!!this.ctx&&this.ctx.state==='running'&&Date.now()-this.beat<500},
  look(){const t=this.ctx?.currentTime;if(t!==undefined&&t!==this.clock){this.clock=t;this.beat=Date.now()}const l=this.live();if(l!==this.was){this.was=l;this.changed()}},
  resume(){try{this.ctx?.resume().catch(()=>{})}catch{}},
  wake(){const s=this.state();if(!s.on||!s.room)return;try{if(!this.ctx)this.open();if(this.ctx.state!=='running')this.resume()}catch{}},
  touch(){ // called inside a tap, the one moment a phone always lets sound start
    const s=this.state();if(!s.on||!s.room||this.live())return;
    try{if(this.ctx&&Date.now()-this.born>1000){const old=this.ctx,at=this.pos,k=this.key;this.open();this.key=null;this.bus=null;old.onstatechange=null;old.close().catch(()=>{});this.sync();if(k===this.key)this.pos=at} // carries on where the tune stopped
      this.wake();this.sync()}catch{}},
  back(){ // the page is in view again: ask a few times, since a phone can refuse at first
    this.beat=0;for(const ms of[0,250,800,1800,3500])setTimeout(()=>{if(!document.hidden&&this.ctx&&!this.live()){
      if(ms>=800&&this.ctx.state==='running')this.ctx.suspend().then(()=>document.hidden||this.resume()).catch(()=>{});else this.resume()}},ms)},
  sync(){ // which tune should be playing now
    const s=this.state(),k=s.on&&s.room||null;if(!this.ctx)return;
    if(k!==this.key){const c=this.ctx.currentTime;if(this.bus){const b=this.bus;b.gain.setTargetAtTime(0,c,.12);setTimeout(()=>b.disconnect(),900)}
      this.key=k;this.bus=null;if(k){this.bus=this.ctx.createGain();this.bus.gain.value=LEVEL[k]||1;this.bus.connect(this.vol);this.pos=0;this.t=c+.25}}
    this.vol.gain.setTargetAtTime(s.vol,this.ctx.currentTime,.1)},
  tick(){const x=this.ctx;if(!x||!this.bus||x.state!=='running')return;const T=tune(this.key);if(this.t<x.currentTime)this.t=x.currentTime+.05;
    while(this.t<x.currentTime+.25){const len=30/T.bpm/(this.state().hurry?1.15:1);playStep(x,this.bus,T,this.pos++,this.t,len);this.t+=len}}
};
setInterval(()=>{music.look();music.tick()},60);
document.addEventListener('visibilitychange',()=>{if(document.hidden)music.ctx?.suspend().catch(()=>{});else music.back()});
addEventListener('pageshow',e=>{if(e.persisted)music.back()});
