/**
 * Houston stadiums from OpenStreetMap leisure=stadium outlines (public/data/houston/stadiums.json,
 * built by tools/stadiums.py from the local OSM extract). Pro/college venues get a two-tier raked
 * seating bowl inside a concrete facade ring around the pitch; school stadiums get home/visitor
 * bleachers with a press box, a track and four light masts. One vertex-coloured mesh + one light mesh.
 * Covered venues and downtown arena outlines use the same batched geometry.
 */
import {arenas} from './arena-outlines.js';
import * as THREE from 'three';

/* name → [stand height m, seat colour] for venues with a full bowl */
const MAJOR = {
  'TDECU Stadium': [34, 0xc8102e], 'Rice Stadium': [30, 0x1d3f7a], 'Shell Energy Stadium': [21.3, 0xf26b1d],
  'Constellation Field': [19, 0x24456e], 'Planet Ford Stadium': [17], 'Darrell Tully Stadium': [14],
  'Legacy Stadium': [16], 'Woodforest Bank Stadium': [15], 'Cy-Fair FCU Stadium': [14], 'Reckling Park': [13, 0x1d3f7a],
  'Schroeder Park': [12, 0xc8102e], 'Delmar Stadium': [12], 'SaberCats Stadium': [10, 0x1b5e9e], 'Butler Stadium': [12],
  'Turner Stadium': [12], 'Klein Memorial Stadium': [12], 'Pearland ISD Stadium': [12], 'Randall Reed Stadium': [13],
};
const CONC = 0xb8b3a9, DARK = 0x2b2e33, TURF = 0x3d8a3b, TRACK = 0x9a4a3c, BLEACH = 0x9aa1a8;

export function createHoustonStadiums({ parent, geoToWorld, baseY = 0, url = '/data/houston/stadiums.json' }) {
  const root = new THREE.Group(); root.name = 'houston-stadiums'; parent.add(root);
  const lights=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const setNight=f=>lights.color.setScalar(.24+.76*f);
  setNight(0);
  const zones=new Map();
  function contains(x,z){
    const rings=zones.get(Math.floor(x/500)+','+Math.floor(z/500));
    if(!rings)return false;
    return rings.some(r=>{
      let inside=false;
      for(let i=0,j=r.length-1;i<r.length;j=i++){
        const [a,b]=r[i],[c,d]=r[j];
        if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
      }
      return inside;
    });
  }
  const ready = fetch(url).then(r=>r.json()).catch(()=>[]).then((list) => {
    const S = { p: [], c: [] }, L = { p: [], c: [] }, col = new THREE.Color();
    const tri = (A, a, b, c, hex) => { A.p.push(...a, ...b, ...c); col.setHex(hex); for (let k = 0; k < 3; k++) A.c.push(col.r, col.g, col.b); };
    const quad = (A, a, b, c, d, hex) => { tri(A, a, b, c, hex); tri(A, a, c, d, hex); };
    const box = (A, x, y, z, sx, sy, sz, hex, ang = 0) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const v = (i, j, k) => { const lx = i * sx / 2, lz = k * sz / 2; return [x + lx * ca - lz * sa, y + (j > 0 ? sy : 0), z + lx * sa + lz * ca]; };
      const q = (a, b, c, d) => quad(A, v(...a), v(...b), v(...c), v(...d), hex);
      q([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]); q([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]);
      q([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]); q([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]);
      q([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]);
    };
    const mast = (x, z, h, ang) => { box(S, x, baseY, z, 0.8, h, 0.8, 0x8c939a); box(L, x, baseY + h, z, 6, 3, 0.7, 0xfff4d6, ang); };
    const fill = (ring, y, hex) => {
      const t = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const [a, b, c] of t) tri(S, [ring[a][0], y, ring[a][1]], [ring[b][0], y, ring[b][1]], [ring[c][0], y, ring[c][1]], hex);
    };
    let n = 0;
    for (const s of [...arenas,...list]) {
      const pts = s.p.map(([la, ln]) => { const w = geoToWorld(la, ln); return [w.x, w.z]; });
      const N = pts.length; if (N < 3) continue;
      const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
      const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
      const cx=(x0+x1)/2,cz=(z0+z1)/2;
      // Fit a minimum-area rectangle instead of weighting densely sampled corners.
      let th=0,area=Infinity,U,V;
      for(let i=0;i<N;i++){
        const j=(i+1)%N, t=Math.atan2(zs[j]-zs[i],xs[j]-xs[i]),a=Math.cos(t),b=Math.sin(t);
        const u=pts.map(([x,z])=>(x-cx)*a+(z-cz)*b),v=pts.map(([x,z])=>(z-cz)*a-(x-cx)*b);
        const w=Math.max(...u)-Math.min(...u),d=Math.max(...v)-Math.min(...v);
        if(w*d<area){area=w*d;th=t+(w<d?Math.PI/2:0);U=Math.max(w,d);V=Math.min(w,d)}
      }
      const ux=Math.cos(th),uz=Math.sin(th);
      const W=(u,v,h)=>[cx+u*ux-v*uz,baseY+h,cz+u*uz+v*ux];
      const B=(u,v,h,w,d,height,color,A=S)=>{const [x,y,z]=W(u,v,h);box(A,x,y,z,w,height,d,color,th)};
      const stripe=(u,v,w,d,color=0xe7e6cd,h=.55)=>quad(S,W(u-w/2,v-d/2,h),W(u+w/2,v-d/2,h),W(u+w/2,v+d/2,h),W(u-w/2,v+d/2,h),color);
      if(!s.c&&!s.pro&&(U<60||V<30))continue;
      for(let gx=Math.floor(x0/500);gx<=Math.floor(x1/500);gx++)for(let gz=Math.floor(z0/500);gz<=Math.floor(z1/500);gz++){
        const key=gx+','+gz;
        if(!zones.has(key))zones.set(key,[]);
        zones.get(key).push(pts);
      }
      function band(lo,hi,color,A=S){
        for(let i=0;i<N;i++){
          const a=pts[i],b=pts[(i+1)%N];
          quad(A,[a[0],baseY+lo,a[1]],[b[0],baseY+lo,b[1]],[b[0],baseY+hi,b[1]],[a[0],baseY+hi,a[1]],color);
        }
      }
      if(s.c||s.pro){
        n++;
        const ball=s.n==='Daikin Park',H=ball?37:s.pro?30:s.h||17;
        band(0,H*.29,ball?0x955443:0x86766b);
        band(H*.29,H*.53,0x284151);
        band(H*.53,H*.56,0xffcf83,L);
        band(H*.56,H-.9,ball?0x895041:0xaca9a2);
        band(H-.9,H,0x39434b);
        fill(pts,baseY+H,0x777e83);
        for(let i=0;i<N;i++){
          const [x,z]=pts[i],[xx,zz]=pts[(i+1)%N],k=Math.ceil(Math.hypot(xx-x,zz-z)/8);
          for(let j=0;j<k;j++)box(S,x+(xx-x)*j/k,baseY,z+(zz-z)*j/k,1.1,H-.2,1.1,0xc3b9a5,th);
        }
        const w=U*.68,d=V*.68,rise=ball?29:s.pro?13:5;
        for(let j=0;j<24;j++){
          const t=j/24,q=(j+1)/24;
          const roof=(a,b)=>W(a*w,(b-.5)*d,H+.25+rise*4*b*(1-b));
          quad(S,roof(-.5,t),roof(.5,t),roof(.5,q),roof(-.5,q),j%8===0?0x586771:ball?0xa5afa8:0xbfc4c4);
          for(const side of [-.5,.5])quad(S,roof(side,t),roof(side,q),W(side*w,(q-.5)*d,H),W(side*w,(t-.5)*d,H),0x3c525d);
        }
        for(const side of [-1,1]){
          B(0,side*d*.51,H,w*1.07,1.7,2.1,0x374652);
          B(0,side*d*.52,H+2,w,1,.48,ball?0xffbc6d:0xfd6554,L);
        }
        continue;
      }
      const baseball=s.s==='baseball'||/Reckling Park|Baseball|Softball/.test(s.n);
      const soccer=s.s==='soccer'||/Shell Energy|Track and Soccer/.test(s.n);
      function pitch(a,b){
        if(s.s==='basketball'){
          stripe(0,0,29,15,0xb88250,.46);
          stripe(0,0,.18,15);
          for(const side of [-1,1]){
            stripe(side*11.6,0,5.7,4.9,0x883832,.48);
            B(side*14,0,.5,.2,.2,3.3,0x494f52);
            B(side*14,0,3.4,.15,1.9,1,0xdeddd9);
          }
          return;
        }
        if(s.s==='rugby_union'){
          stripe(0,0,.3,b*2);
          for(const side of [-1,1]){
            stripe(side*a*.8,0,.3,b*2);
            stripe(0,side*b,a*2,.3);
            for(const post of [-1,1])B(side*a*.8,post*2.8,.5,.22,.22,11,0xffffff);
            B(side*a*.8,0,3.5,.22,5.8,.22,0xffffff);
          }
          return;
        }
        if(baseball){
          const radius=Math.min(a,b)*.7;
          for(let j=0;j<24;j++){
            const P=t=>W(-radius+radius*1.85*Math.cos(t),radius*1.85*Math.sin(t),.48);
            tri(S,W(-radius,0,.48),P((j-12)*Math.PI/48),P((j-11)*Math.PI/48),0x52954b);
          }
          const l=radius*.62;
          for(const [x,z] of [[0,0],[l,l],[2*l,0],[l,-l]])stripe(x-radius,z,2,2);
          quad(S,W(-radius,0,.51),W(l-radius,l,.51),W(2*l-radius,0,.51),W(l-radius,-l,.51),0xba7650);
          const m=l*.67;
          quad(S,W(l-radius-m,0,.52),W(l-radius,m,.52),W(l-radius+m,0,.52),W(l-radius,-m,.52),0x388543);
          stripe(l-radius,0,3,3,0xc78763,.54);
          return;
        }
        for(let i=0;i<12;i++)stripe((i-5.5)*a/6,0,a/6,2*b,i%2?0x458d45:0x39823e,.45);
        for(const side of [-1,1]){
          stripe(0,side*b,2*a,.33);stripe(side*a,0,.33,2*b);
          if(soccer){
            stripe(side*a*.7,0,.3,b*1.2);
            for(const end of [-1,1])stripe(side*a*.85,end*b*.6,a*.3,.3);
            for(const end of [-1,1])B(side*a,end*3.6,.5,.2,.2,2.5,0xeeeeee);
            B(side*a,0,3,.2,7.4,.2,0xeeeeee);
          }else stripe(side*a*.917,0,a*.16,2*b,0x284863,.49);
        }
        stripe(0,0,.4,2*b);
        if(soccer){
          for(let i=0;i<32;i++){
            const P=(j,r)=>W(r*Math.cos(j*Math.PI/16),r*Math.sin(j*Math.PI/16),.56);
            quad(S,P(i,9),P(i+1,9),P(i+1,9.3),P(i,9.3),0xffffff);
          }
        }else for(let j=-10;j<=10;j++)if(j)stripe(j*a/12,0,.24,2*b);
      }
      const m = MAJOR[s.n]; n++;
      if (m) {
        const H = m[0], seat = m[1] || 0x5b6570;
        const rad = pts.reduce((a, [x, z]) => a + Math.hypot(x - cx, z - cz), 0) / N, D = Math.min(H * 1.8, rad * 0.34);
        const inset = (d) => pts.map(([x, z]) => { const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz) || 1, k = Math.min(d, l * 0.75) / l; return [x + dx * k, z + dz * k]; });
        const mid = inset(D * 0.5), inn = inset(D), y = (h) => baseY + h;
        const sd = new THREE.Color(seat).multiplyScalar(0.72).getHex();
        for (let i = 0; i < N; i++) {
          const j = (i + 1) % N, o = pts, P = (r, k, h) => [r[k][0], y(h), r[k][1]];
          quad(S, P(o, i, 0), P(o, j, 0), P(o, j, H), P(o, i, H), CONC);
          quad(S, P(o, i, H), P(o, j, H), P(o, j, H + 1.2), P(o, i, H + 1.2), DARK);
          quad(S, P(o, i, H + 1.2), P(o, j, H + 1.2), P(mid, j, H * 0.56), P(mid, i, H * 0.56), sd);
          quad(S, P(mid, i, H * 0.56), P(mid, j, H * 0.56), P(mid, j, H * 0.46), P(mid, i, H * 0.46), DARK);
          quad(S, P(mid, i, H * 0.46), P(mid, j, H * 0.46), P(inn, j, 1.4), P(inn, i, 1.4), seat);
          quad(S, P(inn, i, 1.4), P(inn, j, 1.4), P(inn, j, 0), P(inn, i, 0), DARK);
        }
        fill(inn,baseY+.35,TURF);
        pitch(Math.min(54,U*.31),Math.min(soccer?34:24.4,V*.28));
        const shell=s.n==='Shell Energy Stadium';
        for(let i=0;i<N;i++){
          const j=(i+1)%N;
          const P=(k,h)=>[cx+(xs[k]-cx)*1.005,baseY+h,cz+(zs[k]-cz)*1.005];
          quad(S,P(i,H*.38),P(j,H*.38),P(j,H*.77),P(i,H*.77),shell?0xda621c:0x384858);
          quad(L,P(i,H*.79),P(j,H*.79),P(j,H*.82),P(i,H*.82),0xffda94);
        }
        if(shell)for(const side of [-1,1])B(0,side*V*.405,H+1.3,U*.64,V*.18,1,0xccccbf);
        B(-U*.405,0,H,1.8,V*.25,8,0x1a2937);
        B(-U*.405+1,0,H+1,.3,V*.22,6,seat,L);
        for (let q = 0; q < 4; q++) { const k = Math.floor((q + 0.5) * N / 4) % N, [x, z] = pts[k]; mast(x, z, H + 16, Math.atan2(cz - z, cx - x) + Math.PI / 2); }
        continue;
      }
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const [x, z] of pts) { const u = (x - cx) * ux + (z - cz) * uz, v = -(x - cx) * uz + (z - cz) * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }

      const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, Lu = u1 - u0, Wv = v1 - v0;
      if (Lu < 60 || Wv < 30) continue;
      const fu = Math.min(Lu * 0.4, 60), fv = Math.min(Wv * 0.3, 30);
      const flat = (a0, a1, b0, b1, h, hex) => quad(S, W(a0, b0, h), W(a1, b0, h), W(a1, b1, h), W(a0, b1, h), hex);
      if(!baseball)flat(uc - fu - Math.min(9,Lu*.09), uc + fu + Math.min(9,Lu*.09), vc - fv - Math.min(8,Wv*.18), vc + fv + Math.min(8,Wv*.18), 0.3, TRACK);
      flat(uc - fu, uc + fu, vc - fv, vc + fv, 0.36, TURF);
      pitch(fu*.94,fv*.95);
      for (const side of [1, -1]) {
        const h = side > 0 ? 8 : 5, d = Math.min(16, (Wv / 2 - fv - 8) * 0.9); if (d < 4) continue;
        const vo = vc + side * (fv + 9 + d), vi = vc + side * (fv + 9), a = uc - fu * 0.8, b = uc + fu * 0.8;
        quad(S, W(a, vi, 0.9), W(b, vi, 0.9), W(b, vo, h), W(a, vo, h), BLEACH);
        quad(S, W(a, vo, 0), W(b, vo, 0), W(b, vo, h), W(a, vo, h), 0x7d848b);
        tri(S, W(a, vi, 0), W(a, vo, 0), W(a, vo, h), 0x7d848b); tri(S, W(b, vi, 0), W(b, vo, 0), W(b, vo, h), 0x7d848b);
        if (side > 0) { const [px, , pz] = W(uc, vo - 2, 0); box(S, px, baseY + h, pz, 22, 5, 5, 0x6d747c, th); }
      }
      for (const su of [-1, 1]) for (const sv of [-1, 1]) { const [x, , z] = W(uc + su * fu * 0.75, vc + sv * (fv + 12), 0); mast(x, z, 24, th); }
    }
    const mk = (A, mat) => {
      if (!A.p.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(A.c, 3));
      g.computeVertexNormals(); g.computeBoundingSphere();
      const me = new THREE.Mesh(g, mat); me.castShadow = me.receiveShadow = mat.type !== 'MeshBasicMaterial'; root.add(me);
    };
    mk(S, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    mk(L, lights);
    return { stadiums: n };
  });
  return { root, ready, contains, setNight };
}
