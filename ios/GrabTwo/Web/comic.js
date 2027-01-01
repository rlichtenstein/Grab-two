// The comic strip after each round. The judge picks what to show (see "scene" in lib/judge.js); this file draws it from the game's own art.
// l = one round from the log: {room, picks, texts, sc, story, win, scene}. Everything random is seeded from the round, so both phones draw the same picture.
import{ROOMS,IT}from'./rooms.js';
import{INK,ATT,P,shapes,at,body}from'./draw.js';

// keep in step with lib/judge.js
export const FATES=['squashed','launched','covered in goo','buried','frozen','toasted','shrunk','tied up','turned to gold','dizzy'];
export const EFFECTS=['explosion','fire','smoke','goo','ice','lightning','jelly beans','sparkles','bubbles','confetti','portal','water'];
const W=400,H1=150,H2=224,GAP=8,PAD=8;
export const SIZE=[W+PAD*2,H1+H2+GAP+PAD*2];

const rng=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return(h>>>0)/4294967296}};
const n1=x=>Math.round(x*10)/10;
const star=(x,y,r1,r2,n,fill,turn=0)=>{let d='';for(let i=0;i<n*2;i++){const a=i*Math.PI/n+turn,r=i%2?r2:r1;d+=(i?'L':'M')+n1(x+r*Math.cos(a))+' '+n1(y+r*Math.sin(a))}return `<path d="${d}Z" fill="${fill}"/>`};
const oval=(x,y,a,b,fill,o='')=>`<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${a}" ry="${b}" fill="${fill}" ${o}/>`;
const line=(d,w=3.5,c=INK)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const puff=(x,y,k,f='#fff')=>`<path transform="translate(${n1(x)} ${n1(y)}) scale(${k})" d="M-18 8C-30 8 -30 -8 -18 -8C-18 -22 2 -24 6 -14C18 -20 30 -8 22 2C28 12 14 18 6 12C0 20 -14 18 -18 8Z" fill="${f}"/>`;
// a fighter standing with its feet at x, y
const who=(c,mood,x,y,sx,sy=sx,rot=0)=>`<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${sx} ${sy}) translate(-32 -70)">${shapes(body(c,mood))}</g>`;
const item=(i,x,y,k,r)=>at(IT[i].a,n1(x),n1(y),k,r);

const FX={
 explosion:(x,y)=>star(x,y-50,104,62,13,'#ff8a1f',.1)+star(x,y-50,74,44,11,'#ffcf33',.3)+star(x,y-50,44,26,9,'#fff',.2),
 fire:(x,y,r)=>[-46,-18,14,44].map((d,i)=>{const h=44+r()*26,X=x+d;return `<path d="M${n1(X)} ${y+6}C${n1(X-26)} ${n1(y-8)} ${n1(X-12)} ${n1(y-h*.6)} ${n1(X+(i%2?6:-6))} ${n1(y-h)}C${n1(X+14)} ${n1(y-h*.6)} ${n1(X+24)} ${n1(y-10)} ${n1(X)} ${y+6}Z" fill="#ff8a1f"/><path d="M${n1(X)} ${y+5}C${n1(X-13)} ${n1(y-4)} ${n1(X-5)} ${n1(y-h*.35)} ${n1(X)} ${n1(y-h*.55)}C${n1(X+7)} ${n1(y-h*.35)} ${n1(X+12)} ${n1(y-4)} ${n1(X)} ${y+5}Z" fill="#ffcf33"/>`}).join(''),
 smoke:(x,y,r)=>[[-58,-8,1],[56,-14,1.1],[-34,-92,.9],[40,-104,.8]].map(([a,b,k])=>puff(x+a+r()*8,y+b,k,'#dfe4ea')).join(''),
 goo:(x,y,r)=>[0,1,2,3,4].map(i=>oval(x-70+i*34+r()*10,y+2+r()*8,12+r()*12,6,'#8bdc4a')).join(''),
 ice:(x,y,r)=>[-60,-34,36,62].map(d=>{const h=30+r()*34;return `<path d="M${x+d-9} ${y+4}L${n1(x+d+r()*6)} ${n1(y-h)}L${x+d+11} ${y+4}Z" fill="#c9f0fb"/>`}).join(''),
 lightning:(x)=>`<path d="M${x+8} -10L${x-34} 62H${x-8}L${x-28} 122L${x+34} 44H${x+6}L${x+34} -10Z" fill="#ffcf33"/>`,
 'jelly beans':(x,y,r)=>Array.from({length:34},()=>{const a=r()*Math.PI,d=r()*96,X=x+Math.cos(a)*d*1.1,Y=y+4-Math.sin(a)*d*.95;return `<ellipse transform="rotate(${r()*180|0} ${n1(X)} ${n1(Y)})" cx="${n1(X)}" cy="${n1(Y)}" rx="7" ry="4.6" stroke-width="2" fill="${P['roygbpv'[r()*7|0]]}"/>`}).join(''),
 sparkles:(x,y,r)=>[[-66,-60],[58,-92],[72,-30],[-44,-112],[20,-128]].map(([a,b])=>star(x+a+r()*8,y+b,13,4,4,'#fff6b8')).join(''),
 bubbles:(x,y,r)=>Array.from({length:12},()=>oval(x-80+r()*160,y-130+r()*130,...(q=>[q,q])(5+r()*9|0),'#d9f4ff','fill-opacity=".8"')).join(''),
 confetti:(x,y,r)=>Array.from({length:30},()=>{const X=r()*W,Y=r()*150;return `<rect transform="rotate(${r()*180|0} ${n1(X)} ${n1(Y)})" x="${n1(X)}" y="${n1(Y)}" width="9" height="5" stroke-width="1.8" fill="${P['roygbpv'[r()*7|0]]}"/>`}).join(''),
 portal:(x,y)=>oval(x,y-62,68,78,'#8a56e0')+oval(x,y-62,50,60,'#2a2140')+line(`M${x-30} ${y-80}C${x-10} ${y-116} ${x+34} ${y-90} ${x+24} ${y-56}C${x+14} ${y-28} ${x-18} ${y-36} ${x-12} ${y-60}`,4,'#ff8fc0'),
 water:(x,y)=>`<path transform="translate(0 14)" d="M${x-96} ${y+12}C${x-90} ${y-16} ${x-66} ${y-26} ${x-52} ${y-8}C${x-40} ${y-32} ${x-10} ${y-32} ${x} ${y-8}C${x+12} ${y-32} ${x+40} ${y-30} ${x+50} ${y-8}C${x+66} ${y-26} ${x+92} ${y-14} ${x+96} ${y+12}Z" fill="#6fc6ea"/>`};
const BEHIND=['explosion','portal','lightning','confetti','smoke'];

// when the judge gave no directions (you scored it yourselves, or an old game), work something out from what was written
function guess(l){
  const w=l.win<0?0:l.win,t=(l.texts[w]||'').toLowerCase(),has=(...a)=>a.some(x=>t.includes(x));
  const fx=[];for(const[e,...k]of[['jelly beans','jelly bean'],['fire','fire','burn','flam'],['ice','ice','freez','frost'],['explosion','explo','boom','blow up','bomb'],['lightning','lightning','zap','electr'],['portal','portal'],['water','water','flood','hose'],['goo','goo','slime','sticky','stick'],['smoke','smoke','stink'],['bubbles','bubble','soap']])if(has(...k))fx.push(e);
  const fate=has('gold','midas')?'turned to gold':has('shrink','tiny')?'shrunk':has('freez','ice')?'frozen':has('burn','fire')?'toasted':has('stick','stuck','glue','slime')?'covered in goo':has('bury','avalanche','pile')?'buried':has('tie','rope','wrap')?'tied up':has('launch','blast','throw','cannon')?'launched':has('drop','crush','squash','giant','flat')?'squashed':'dizzy';
  return{u:l.picks,fin:l.picks[w].slice(0,2),how:fate==='squashed'?'falls':'flies',fate,fx:fx.slice(0,2),sound:'POW!'};
}

export function comic(l,round,names){
  const S={...guess(l),...(l.scene||{})},r=rng(l.room+round+l.texts.join('|')),R=ROOMS[l.room],text=[];
  const ok=a=>(a||[]).filter(i=>IT[i]),u=[0,1].map(p=>{const a=ok(S.u?.[p]);return a.length?a:ok(l.picks[p])});
  const bg=(k,x,y)=>`<rect width="${W}" height="${H2}" fill="${R.bg}"/><g transform="translate(${x} ${y}) scale(${k})">${shapes(R.sc)}</g><rect width="${W}" height="${H2}" fill="#fff" fill-opacity=".34" stroke="none"/>`;
  // ---- panel one: both attacks fly
  let a=bg(1,0,-10)+star(200,80,58,32,11,'#fff',.2)+star(200,80,40,22,9,'#ffcf33',.4);
  a+=line('M96 58H118M88 78H112M96 98H116M304 58H282M312 78H288M304 98H284');
  [0,1].forEach(p=>{const d=p?-1:1,X=p?W:0;u[p].slice(0,2).reverse().forEach((i,n,q)=>{const top=n===q.length-1;a+=item(i,X+d*(top?150:122),top?66:120,top?1.05:.72,d*(top?16:-14))})});
  a+=who('r','ready',46,146,1.12)+who('b','ready',354,146,1.12);
  // ---- panel two: how it ends
  const draw0=l.win<0,w=draw0?0:l.win,wx=w?326:74,lx=draw0?290:w?126:274,dir=lx>wx?1:-1,y=204,c='rb'[1-w];
  let b=bg(1.4,-80,0);const fx=(S.fx||[]).filter(e=>FX[e]).slice(0,3),fin=ok(S.fin),f0=fin[0]||u[w][0],f1=fin[1];
  if(draw0){
    b+=star(200,120,150,96,15,'#ffcf33',.1)+star(200,120,104,66,13,'#fff',.3)+item(u[0][0],150,62,1,-20)+item(u[1][0],250,62,1,20)+who('r','ko',110,y,1.35,1.35,-8)+who('b','ko',290,y,1.35,1.35,8);
  }else{
    const fate=S.fate,how=S.how,heavy=fate==='squashed',up=fate==='launched';
    if(!fx.includes('explosion')&&!fx.includes('portal'))b+=star(lx,up?92:138,116,74,14,'#fff6b8',.15);
    fx.filter(e=>BEHIND.includes(e)).forEach(e=>b+=FX[e](lx,y,r));
    if(how==='giant'&&!heavy&&fate!=='buried')b+=item(f0,lx+dir*14,96,2.5,dir*8);
    // the loser
    if(heavy)b+=puff(lx-78,y-4,.9)+puff(lx+80,y-6,1)+who(c,'ko',lx,y+4,1.7,.68);
    else if(up)b+=line(`M${lx-dir*56} ${y}C${lx-dir*50} ${y-50} ${lx-dir*34} ${y-70} ${lx-dir*20} ${y-84}M${lx-dir*30} ${y+2}C${lx-dir*26} ${y-34} ${lx-dir*14} ${y-54} ${lx-dir*2} ${y-66}`,4)+puff(lx-dir*46,y+2,.9)+who(c,'shock',lx+dir*22,118,1.25,1.25,dir*38);
    else if(fate==='shrunk')b+=who(c,'shock',lx,y,.5)+line(`M${lx-46} ${y-52}L${lx-24} ${y-34}M${lx+46} ${y-52}L${lx+24} ${y-34}M${lx-54} ${y-10}H${lx-32}M${lx+54} ${y-10}H${lx+32}`);
    else if(fate==='turned to gold')b+=who('u','shock',lx,y,1.45)+FX.sparkles(lx,y,r);
    else if(fate==='toasted')b+=who('m','shock',lx,y,1.4)+puff(lx-20,y-112,.7,'#dfe4ea')+puff(lx+22,y-126,.55,'#dfe4ea');
    else if(fate==='frozen')b+=who(c,'shock',lx,y,1.35)+`<path d="M${lx-60} ${y+6}L${lx-66} ${y-96}L${lx-40} ${y-118}H${lx+46}L${lx+64} ${y-92}L${lx+58} ${y+6}Z" fill="#b5e8f7" fill-opacity=".62"/>`+line(`M${lx-46} ${y-76}L${lx-28} ${y-98}M${lx-46} ${y-52}L${lx-34} ${y-66}`,4,'#fff');
    else b+=who(c,fate==='buried'||fate==='tied up'?'shock':'ko',lx,y,1.42,1.42,fate==='dizzy'?dir*7:0);
    if(fate==='covered in goo')b+=`<path d="M${lx-44} ${y-62}C${lx-54} ${y-116} ${lx+54} ${y-118} ${lx+44} ${y-60}C${lx+44} ${y-40} ${lx+34} ${y-40} ${lx+32} ${y-58}C${lx+30} ${y-74} ${lx+20} ${y-72} ${lx+18} ${y-60}C${lx+18} ${y-22} ${lx+4} ${y-24} ${lx+4} ${y-60}C${lx} ${y-76} ${lx-10} ${y-74} ${lx-12} ${y-62}C${lx-12} ${y-40} ${lx-26} ${y-40} ${lx-26} ${y-60}C${lx-30} ${y-70} ${lx-40} ${y-70} ${lx-44} ${y-62}Z" fill="${fx.includes('jelly beans')?'#ff8fc0':'#8bdc4a'}"/>`+FX.goo(lx,y,r);
    if(fate==='tied up')b+=[-62,-48,-34].map(d=>line(`M${lx-40} ${y+d}C${lx-14} ${y+d+12} ${lx+16} ${y+d+12} ${lx+40} ${y+d}`,9)+line(`M${lx-40} ${y+d}C${lx-14} ${y+d+12} ${lx+16} ${y+d+12} ${lx+40} ${y+d}`,5,'#ecc083')).join('');
    // what did it
    if(fate==='buried'){const pile=[[-62,4],[-36,-4],[-8,0],[22,-4],[52,2],[-48,-26],[-18,-28],[14,-28],[42,-24]];pile.forEach(([X,Y],n)=>b+=item(n%3===2&&f1?f1:f0,lx+X,y+Y-6,.72,r()*120-60))}
    else if(heavy)b+=item(f0,lx,how==='giant'?78:90,how==='giant'?2.3:1.9,dir*-6)+line(`M${lx-74} 22V52M${lx+74} 22V52M${lx-60} 8V34M${lx+60} 8V34`);
    else if(how==='swarm')Array.from({length:9},(_,n)=>{const t=n/9*Math.PI*2+r();b+=item(n%3===2&&f1?f1:f0,lx+Math.cos(t)*(74+r()*14),112+Math.sin(t)*(64+r()*10),.55,r()*360|0)});
    else if(how==='falls')b+=item(f0,lx+(up?-dir*60:0),up?150:48,1.25,dir*18)+line(`M${lx-34} 2V20M${lx+34} 2V20`);
    else if(how!=='giant')b+=item(f0,lx-dir*66,up?168:112,1.15,dir*20)+line(`M${lx-dir*112} 96H${lx-dir*134}M${lx-dir*108} 114H${lx-dir*138}M${lx-dir*112} 132H${lx-dir*130}`);
    if(f1&&fate!=='buried'&&how!=='swarm')b+=item(f1,lx+dir*62,up?186:heavy?176:168,.8,dir*-24);
    fx.filter(e=>!BEHIND.includes(e)&&!(e==='goo'&&fate==='covered in goo')&&!(e==='sparkles'&&fate==='turned to gold')).forEach(e=>b+=FX[e](lx,y,r));
    if(fate==='dizzy')b+=line(`M${lx-44} ${y-112}C${lx-30} ${y-126} ${lx+34} ${y-126} ${lx+44} ${y-112}`,3);
    b+=who('rb'[w],'win',wx,y+4,1.4);
  }
  const sound=String(draw0?'KABOOM!':S.sound||'POW!').toUpperCase().replace(/[^A-Z!]/g,'').slice(0,10)||'POW!';
  const size=Math.min(44,Math.round(215/sound.length));
  text.push({t:sound,x:PAD+(draw0?200:wx+(w?-26:26)),y:PAD+H1+GAP+(draw0?48:52),s:size,rot:draw0?0:w?6:-6,fill:'#ffe14d',edge:1,f:'"Dela Gothic One"'});
  const cap=`Round ${round}: ${R.n}`,cw=Math.round(cap.length*7.1+18);
  text.push({t:cap,x:PAD+8+cw/2,y:PAD+20,s:13,rot:0,fill:INK,f:'Rubik',b:700});
  const panel=(yy,h,inner)=>`<svg x="${PAD}" y="${yy}" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${inner}</svg><rect x="${PAD}" y="${yy}" width="${W}" height="${h}" fill="none" stroke-width="4"/>`;
  const art=`<rect width="${SIZE[0]}" height="${SIZE[1]}" fill="#fffdf6" stroke="none"/>`+panel(PAD,H1,a+`<rect x="4" y="4" width="${cw}" height="24" fill="#ffe27a"/>`)+panel(PAD+H1+GAP,H2,b);
  const alt=draw0?'Comic: both fighters knock each other out':`Comic: ${names[w]} wins and ${names[1-w]} is ${S.fate}`;
  return{art,text,alt};
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const open=x=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE[0]} ${SIZE[1]}" ${ATT} ${x}>`;
export function comicSvg(l,round,names){
  const c=comic(l,round,names);
  return open(`class="comic" role="img" aria-label="${esc(c.alt)}"`)+c.art+c.text.map(t=>`<text transform="translate(${t.x} ${t.y}) rotate(${t.rot})" text-anchor="middle" font-family='${t.f},sans-serif' font-size="${t.s}" font-weight="${t.b||400}" fill="${t.fill}" ${t.edge?`stroke="${INK}" stroke-width="9" paint-order="stroke"`:'stroke="none"'}>${esc(t.t)}</text>`).join('')+'</svg>';
}
// a picture file to save or send, with a line saying who won
export async function comicPng(l,round,names){
  const c=comic(l,round,names),k=3,foot=34,cv=document.createElement('canvas');cv.width=SIZE[0]*k;cv.height=(SIZE[1]+foot)*k;
  const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(open(`width="${SIZE[0]*k}" height="${SIZE[1]*k}"`)+c.art+'</svg>');
  await Promise.all([img.decode(),document.fonts.load('400 40px "Dela Gothic One"'),document.fonts.load('700 13px Rubik')]);
  const x=cv.getContext('2d');x.scale(k,k);x.fillStyle='#fffdf6';x.fillRect(0,0,SIZE[0],SIZE[1]+foot);x.drawImage(img,0,0,...SIZE);
  x.lineJoin='round';
  for(const t of c.text){x.save();x.translate(t.x,t.y);x.rotate(t.rot*Math.PI/180);x.textAlign='center';x.font=`${t.b||400} ${t.s}px ${t.f},sans-serif`;if(t.edge){x.lineWidth=9;x.strokeStyle=INK;x.strokeText(t.t,0,0)}x.fillStyle=t.fill;x.fillText(t.t,0,0);x.restore()}
  x.fillStyle=INK;x.font='700 14px Rubik,sans-serif';x.fillText(l.win<0?`${names[0]} v ${names[1]}: dead even`:`${names[l.win]} beats ${names[1-l.win]}`,PAD,SIZE[1]+17);
  x.textAlign='right';x.font='400 12px Rubik,sans-serif';x.fillText(location.host,SIZE[0]-PAD,SIZE[1]+17);
  return new Promise(r=>cv.toBlob(r,'image/png'));
}
