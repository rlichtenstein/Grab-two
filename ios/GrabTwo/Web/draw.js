/* ---------- drawing ----------
   Each picture is a string of shapes split by ";". First letter = colour, then
   "@x,y,rx,ry" ellipse, "=x,y,w,h,r" rectangle, "M..." path. "_" = outline only. "!c5M..." = thick coloured line. */
export const INK='#1d1433';
export const P={r:'#f0443a',o:'#ff8a1f',y:'#ffcf33',g:'#3fbf73',G:'#1d7a4c',b:'#2f7bff',B:'#1f3f9e',p:'#ff8fc0',v:'#8a56e0',w:'#ffffff',n:'#9a5a2c',t:'#ecc083',s:'#c9d2dc',k:'#2a2140',l:'#b5e8f7',m:'#7b8794',u:'#e8ae2b'};
export const shapes=s=>s.split(';').filter(Boolean).map(q=>{
  if(q[0]==='!')return `<path d="${q.slice(3)}" fill="none" stroke="${INK}" stroke-width="${+q[2]+5}"/><path d="${q.slice(3)}" fill="none" stroke="${P[q[1]]}" stroke-width="${q[2]}"/>`;
  const f=q[0]==='_'?'none':P[q[0]],r=q.slice(1);
  if(r[0]==='@'){const[x,y,a,b=a]=r.slice(1).split(',');return `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"/>`}
  if(r[0]==='='){const[x,y,w,h,c=0]=r.slice(1).split(',');return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${c}" fill="${f}"/>`}
  return `<path d="${r}" fill="${f}"/>`}).join('');
export const ATT=`stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
export const pic=s=>`<svg viewBox="-3 -3 70 70" aria-hidden="true" ${ATT}>${shapes(s)}</svg>`;
export const at=(s,x,y,k,r=0)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${k}) translate(-32 -32)">${shapes(s)}</g>`;
export const scene=s=>`<svg class="scene" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true" ${ATT}>${shapes(s)}</svg>`;
export const FACE={
  ready:'w@24,27,6,8;w@41,27,6,8;k@26,28,2.5;k@43,28,2.5;_M25 43C30 47 37 47 42 42;_M17 17L28 20M47 17L38 20',
  win:'_M19 28C21 21 28 21 29 28M36 28C38 21 45 21 46 28;kM20 37H46C45 53 21 53 20 37Z;p@33,46,6,3',
  ko:'_M19 22L29 32M29 22L19 32M36 22L46 32M46 22L36 32;_M22 46C26 40 30 50 34 44C38 40 41 48 45 44;y@14,6,4;y@33,1,4;y@51,7,4',
  shock:'w@23,26,8,10;w@42,26,8,10;k@22,26,2.5;k@41,26,2.5;k@32,46,6,7'};
export const body=(c,m)=>`!${c}8M8 42L-2 ${m==='win'?22:52};!${c}8M56 42L66 ${m==='win'?22:52};!${c}8M24 56V68;!${c}8M41 56V68;${c}M32 6C58 6 60 26 58 44C57 62 7 62 6 44C4 26 6 6 32 6Z;`+FACE[m];
