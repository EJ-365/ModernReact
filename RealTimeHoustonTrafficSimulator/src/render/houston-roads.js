import {joinDecks,alignRoads} from './road-alignment.js';
import {roadFrame} from '../engine/runtime.js';
import {curbStreet} from './residential-parking.js';
import {alignStripes} from './road-details.js';
import {clearPiers} from './pier-clearance.js';
import {circleArcs,circleAt} from './roundabouts.js';
import {clearBay} from './parking.js';
import {curbBays,parkedCars} from './parking.js';
import {uptown,streetOaks} from './uptown.js';
import {directionalLanes,roadPaint,applyRoadPaint} from './road-paint.js';
/**
 * Houston road network at true scale from OpenStreetMap (public/data/houston).
 * - Every way is a lane-width ribbon; widths come from OSM lanes/width tags.
 * - Bridges/overpasses use OSM bridge + layer tags; approaches ramp at a real
 *   ~4.5% grade through the connected way graph, so decks never jump or morph.
 * - Geometry is merged per chunk and material (a handful of draw calls), built in
 *   time slices; minor/local streets stream in 4 km tiles around the camera.
 * Input coordinates are metres (unitsPerMile 1609.344); `k` maps metres → world units.
 */
import * as THREE from 'three';

const GRADE = 0.045;
const LAYER_H = 6.8;
const CHUNK = 3000;
const CLASS = {
  motorway: { c: 0x8c8d8e, y: 0.16, edge: 1 }, trunk: { c: 0x88898a, y: 0.15, edge: 1 },
  motorway_link: { c: 0x8a8b8c, y: 0.17, edge: 1 }, trunk_link: { c: 0x868788, y: 0.15, edge: 1 },
  primary: { c: 0x6a6b6c, y: 0.12, edge: 1 }, primary_link: { c: 0x6a6b6c, y: 0.12, edge: 1 },
  secondary: { c: 0x646566, y: 0.09 }, secondary_link: { c: 0x646566, y: 0.09 },
  tertiary: { c: 0x5f6061, y: 0.07 }, tertiary_link: { c: 0x5f6061, y: 0.07 },
  residential: { c: 0x696969, y: 0.04 }, unclassified: { c: 0x6e6f70, y: 0.04 }, living_street: { c: 0x7a7b7c, y: 0.04 },
};

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

function makeMaterials() {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4800; i++) { const v = 164 + rnd() * 46 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.5, 1 + rnd() * 1.5); }
    // Weathered aggregate and two worn tire paths baked into the existing tile.
    for(const x of [w*.26,w*.74]){
      const strip=g.createLinearGradient(x-23,0,x+23,0);
      strip.addColorStop(0,'rgba(30,28,25,0)');strip.addColorStop(.5,'rgba(30,28,25,.062)');strip.addColorStop(1,'rgba(30,28,25,0)');
      g.fillStyle=strip;g.fillRect(x-23,0,46,h);
    }
    for(let i=0;i<42;i++){
      g.fillStyle='rgba(80,72,65,.044)';
      g.beginPath();g.ellipse(18+rnd()*220,20+rnd()*215,1+rnd()*5,2+rnd()*14,.17,0,Math.PI*2);g.fill();
    }
    // Subtle aggregate and sealed seams, without random crossing scratches.
    g.fillStyle='rgba(36,39,42,.09)';
    g.fillRect(0,0,w,2);g.fillRect(0,0,2,h);
  });
  /* Soft concrete — low-contrast grit (bright speckles caused night “glitter” under city fill) */
  const concrete = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#7a7872'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const v = 110 + rnd() * 28 | 0;
      g.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
      g.fillRect(rnd() * w, rnd() * h, 1 + (rnd() * 2 | 0), 1);
    }
    g.fillStyle = 'rgba(40,40,40,0.28)'; g.fillRect(0, h - 6, w, 6);
  });
  return {
    yieldMark:new THREE.MeshLambertMaterial({color:0xdcdad0,side:THREE.DoubleSide}),
    curb: new THREE.MeshLambertMaterial({map:concrete,color:0xe3dfda}),
    surface: new THREE.MeshLambertMaterial({ map: asphalt, vertexColors: true, emissive: 0x000000, emissiveIntensity: 0 }),
    deck: new THREE.MeshLambertMaterial({ map: concrete, color: 0xbebbb3, side: THREE.DoubleSide }),
    under: new THREE.MeshLambertMaterial({ color: 0x5c5b56, side: THREE.DoubleSide }),
    pier: new THREE.MeshLambertMaterial({ map: concrete, color: 0xb2afa6 }),
    berm: new THREE.MeshLambertMaterial({ color: 0x858d65, side: THREE.DoubleSide }),
  };
}

/** Accumulates indexed triangle strips for one (chunk, material) bucket. */
class Bucket {
  constructor(color) { this.p = []; this.n = []; this.uv = []; this.layout=color?[]:null; this.c = color ? [] : null; this.i = []; }
  get vc() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, u, v, col) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v);
    if (this.c) this.c.push(col.r, col.g, col.b);
  }
  /* counter-clockwise seen from above (+Y) so FrontSide road surfaces face the camera */
  quad(a) { this.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if(this.layout)g.setAttribute('roadLayout',new THREE.Float32BufferAttribute(this.layout,3));
    if (this.c) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.vc > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** Polyline with per-point height, tangent-normal frames and arc length. */
export function frame(pts, ys) {
  const fast=roadFrame(pts,ys);
  if(fast)return fast;
  return frameJS(pts,ys);
}
export function frameJS(pts,ys){
  const n = pts.length / 2, nx = new Float32Array(n), nz = new Float32Array(n), m = new Float32Array(n), cum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
    let ax = 0, az = 0, bx = 0, bz = 0;
    if (i > 0) { ax = pts[2 * i] - pts[2 * i0]; az = pts[2 * i + 1] - pts[2 * i0 + 1]; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; }
    if (i < n - 1) { bx = pts[2 * i1] - pts[2 * i]; bz = pts[2 * i1 + 1] - pts[2 * i + 1]; const l = Math.hypot(bx, bz) || 1; bx /= l; bz /= l; }
    let tx = ax + bx, tz = az + bz; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    nx[i] = -tz; nz[i] = tx;
    const sx = i > 0 ? ax : bx, sz = i > 0 ? az : bz;
    m[i] = 1 / Math.max(0.5, Math.abs(nx[i] * -sz + nz[i] * sx));
    if (i > 0) cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  }
  return { n, pts, ys, nx, nz, m, cum };
}

function resample(p, step, need) {
  const out = [p[0], p[1]];
  let s = 0;
  for (let i = 2; i < p.length; i += 2) {
    const x0 = p[i - 2], z0 = p[i - 1], x1 = p[i], z1 = p[i + 1];
    const L = Math.hypot(x1 - x0, z1 - z0), k = !need || need(s, s + L) ? Math.max(1, Math.ceil(L / step)) : 1;
    s += L;
    for (let j = 1; j <= k; j++) out.push(x0 + (x1 - x0) * j / k, z0 + (z1 - z0) * j / k);
  }
  return out;
}

const nodeKey = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
function wayLen(p) { let L = 0; for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return L; }
function deckH(r) {
  // OSM layer orders crossings. A neighborhood street over a drain is nearly level.
  if (/^(residential|living_street|unclassified|service|tertiary)$/.test(r.h))
    return r.b && r.y>1 ? r.y*LAYER_H : r.b ? .42 : 0;
  if (r.y > 0 && (r.b||/^(motorway|trunk)/.test(r.h))) return r.y * LAYER_H;
  if (r.b) return /^(motorway|trunk)/.test(r.h) ? 5.5 : 1.6;
  return 0;
}

/** Heights at way endpoints: bridges pin their layer height; approaches relax at GRADE. */
export function solveHeights(roads) {
  const H = new Map();
  const ends = roads.map((r) => {
    const p = r.p, L = wayLen(p);
    return { a: nodeKey(p[0], p[1]), b: nodeKey(p[p.length - 2], p[p.length - 1]), L, d: deckH(r) };
  });
  /* at-grade junctions (3+ ordinary ways, no bridge) stay on the ground: before, a short ramp could lift the
     frontage road / cross street it joins, which made roads hump up and "merge" into each other */
  const deg = new Map(), bridgeNode = new Set();
  ends.forEach((e) => { for (const k of [e.a, e.b]) { deg.set(k, (deg.get(k) || 0) + 1); if (e.d) bridgeNode.add(k); } });
  const pinned = new Set();
  for (const [k, n] of deg) if (n >= 3 && !bridgeNode.has(k)) pinned.add(k);
  for(const r of roads){
    if(r.b||/^(motorway|trunk)/.test(r.h))continue;
    for(let i=2;i<r.p.length-2;i+=2){
      const key=nodeKey(r.p[i],r.p[i+1]);
      if(deg.has(key)&&!bridgeNode.has(key))pinned.add(key);
    }
  }
  // A split immediately beyond a bridge is still on the deck (I-69 at the West Loop).
  for(let i=0;i<ends.length;i++){
    const {a,b,L}=ends[i];
    if(L>=2||!/^(motorway|trunk)$/.test(roads[i].h))continue;
    if(bridgeNode.has(a))pinned.delete(b);
    if(bridgeNode.has(b))pinned.delete(a);
  }
  const bump = (k, h) => { if (pinned.has(k)) return false; if (h > (H.get(k) || 0)) { H.set(k, h); return true; } return false; };
  ends.forEach((e) => { if (e.d) { bump(e.a, e.d); bump(e.b, e.d); } });
  for (let it = 0; it < 12; it++) {
    let changed = false;
    for (const e of ends) {
      const ha = H.get(e.a) || 0, hb = H.get(e.b) || 0;
      if (bump(e.b, Math.max(e.d, ha - GRADE * e.L))) changed = true;
      if (bump(e.a, Math.max(e.d, hb - GRADE * e.L))) changed = true;
    }
    if (!changed) break;
  }
  return { H, ends };
}

export function profile(r, e, H) {
  const ha = H ? H.get(e.a) || 0 : 0, hb = H ? H.get(e.b) || 0 : 0;
  if (!ha && !hb && !e.d) return null;
  const L0 = wayLen(r.p);
  /* a ramp too short for the normal 4.5 % grade gets steeper (up to the real end height) instead of ending in mid-air */
  const gA = !e.d && ha > hb ? Math.max(GRADE, (ha - hb) / Math.max(L0, .001)) : GRADE;
  const gB = !e.d && hb > ha ? Math.max(GRADE, (hb - ha) / Math.max(L0, .001)) : GRADE;
  const ra = ha / gA + 30, rb = L0 - hb / gB - 30;
  const p = e.d ? resample(r.p, 10) : resample(r.p, 8, (s0, s1) => s0 < ra || s1 > rb);
  const n = p.length / 2, ys = new Float32Array(n);
  let s = 0; const L = wayLen(p);
  for (let i = 0; i < n; i++) {
    if (i) s += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
    let y = Math.max(e.d, ha - gA * s, hb - gB * (L - s), 0);
    if(H && ha>1 && hb>1 && L>0 && L<230)y=Math.max(y,ha+(hb-ha)*s/L);
    if (!H && e.d) { const t = Math.min(s, L - s); y = e.d * Math.min(1, t / Math.max(8, e.d / GRADE)); }
    ys[i] = y;
  }
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i < n - 1; i++) ys[i] = (ys[i - 1] + 2 * ys[i] + ys[i + 1]) / 4;
  return { p, ys };
}

export function createHoustonRoads({ parent, k = 1, kv = k, base = '/data/houston/', baseY = 0, offset = 60, eco=false, slice = 12 }) {
  const root = new THREE.Group(); root.name = 'houston-roads'; parent.add(root);
  const mats = makeMaterials();applyRoadPaint(mats.surface);
  const tmpC = new THREE.Color();
  const X = (x) => (x - offset) * k + offset, Z = X;
  const pierGeo = new THREE.BoxGeometry(1, 1, 1); pierGeo.translate(0, 0.5, 0);
  const colGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, true); colGeo.translate(0, 0.5, 0);
  const stats = { ways: 0, tris: 0, tiles: 0 };
  /* 10 m grid of deck heights on the major network: heightAt(x,z,hint) → world Y of the surface */
  /* numeric cell keys: heightAt runs per car per frame, and string keys cost 9 concatenations a call */
  const HG = 10, hgrid = new Map(), hkey = (gx, gz) => (gx + 50000) * 100000 + (gz + 50000);
  function noteHeights(pts, ys, cls) {
    for (let i = 0; i < pts.length / 2; i++) {
      const key = hkey(Math.floor(pts[2 * i] / HG), Math.floor(pts[2 * i + 1] / HG));
      let a = hgrid.get(key); if (!a) hgrid.set(key, (a = []));
      a.push(baseY + ((ys ? ys[i] : 0) + cls.y) * kv);
    }
  }
  function heightAt(x, z, hint) {
    const mx = (x - offset) / k + offset, mz = (z - offset) / k + offset;
    const gx = Math.floor(mx / HG), gz = Math.floor(mz / HG);
    let best = null, bd = 1e9;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const a = hgrid.get(hkey(gx + dx, gz + dz)); if (!a) continue;
      for (const y of a) { const d = Math.abs(y - (hint == null ? 0 : hint)); if (d < bd) { bd = d; best = y; } }
    }
    return best;
  }
  const paint = new Set();
  const net = [];
  const PAINT = { curb:1 };

  function emitWay(r, prof, buckets) {
    const cls = CLASS[r.h] || CLASS.residential;
    const pts = prof ? prof.p : r.p, ys = prof ? prof.ys : null;
    const f = frame(pts, ys);
    if(r.startJoin)[f.nx[0],f.nz[0],f.m[0]]=r.startJoin;
    if(r.endJoin)[f.nx[f.n-1],f.nz[f.n-1],f.m[f.n-1]]=r.endJoin;
    if (buckets.major) { noteHeights(pts, ys, cls); net.push({ r, f, ys, cy: cls.y }); }
    else if (buckets.tileNet) buckets.tileNet.push({ r, f, ys, cy: cls.y });
    const w = r.w, hw = w / 2;
    /* per-vertex width scale: ends blend smoothly to the width of the way they continue into (see taperEnds) */
    const sc = new Float32Array(f.n).fill(1);
    if (!r.j&&(r.wa || r.wb)) {
      const L = f.cum[f.n - 1] || 1, ease = (t) => t * t * (3 - 2 * t);
      for (let i = 0; i < f.n; i++) {
        const c = f.cum[i];
        if (r.wa) { const T = Math.min(L / 2, 25 + 10 * Math.abs(r.wa - w)); if (c < T) sc[i] = (r.wa + (w - r.wa) * ease(c / T)) / w; }
        if (r.wb) { const T = Math.min(L / 2, 25 + 10 * Math.abs(r.wb - w)); if (L - c < T) sc[i] = (r.wb + (w - r.wb) * ease((L - c) / T)) / w; }
      }
    }
    if(r.wa||r.wb)f.laneScale=sc.map(scale=>Math.max(.5,hw*scale-.6)/Math.max(.5,hw-.6));
    const elevated = ys && ys.some((y) => y > 0.9);
    /* only real OSM bridges stand on piers; approaches sit on earth fill (Houston TxDOT style) */
    const isBridge = elevated && !!(r.b || r.y > 0 || (/^(motorway|trunk)/.test(r.h) && ys.some(y=>y>3)));
    const raised = isBridge;
    tmpC.setHex(isBridge ? 0xb2b0a9 : cls.c);
    const yAt = (i) => (baseY + ((ys ? ys[i] : 0) + cls.y) * kv);
    // Taper the roadway, keeping parapet thickness constant at seams.
    const edge=(off,i)=>f.m[i]*(Math.abs(off)<=hw?off*sc[i]:off+Math.sign(off)*hw*(sc[i]-1));
    const strip = (bk, lo, hi, dy, uScale, vScale, col) => {
      const b = bk.vc;
      for (let i = 0; i < f.n; i++) {
        const x = f.pts[2 * i], z = f.pts[2 * i + 1], y = yAt(i) + dy * kv;
        bk.vert(X(x + f.nx[i] * edge(lo,i)), y, Z(z + f.nz[i] * edge(lo,i)), 0, 1, 0, lo * uScale, (f.cum[i]+(r.stripeStart||0)) * vScale, col);
        bk.vert(X(x + f.nx[i] * edge(hi,i)), y, Z(z + f.nz[i] * edge(hi,i)), 0, 1, 0, hi * uScale, (f.cum[i]+(r.stripeStart||0)) * vScale, col);
        if (i) bk.quad(b + 2 * (i - 1));
      }
    };
    const wall = (bk, off, y0, y1) => {
      const b = bk.vc;
      for (let i = 0; i < f.n; i++) {
        const x = X(f.pts[2 * i] + f.nx[i] * edge(off,i)), z = Z(f.pts[2 * i + 1] + f.nz[i] * edge(off,i)), y = yAt(i);
        const sn = Math.sign(off);
        bk.vert(x, y + y0 * kv, z, f.nx[i] * sn, 0, f.nz[i] * sn, f.cum[i] / 6, 0);
        bk.vert(x, y + y1 * kv, z, f.nx[i] * sn, 0, f.nz[i] * sn, f.cum[i] / 6, 1);
        if (i) bk.quad(b + 2 * (i - 1));
      }
    };
    const asphalt=buckets('surface'),[half,count,kind]=roadPaint(r);
    for(let i=0;i<f.n*2;i++)asphalt.layout.push(half,count,kind);
    strip(asphalt, -hw, hw, 0, 1 / 7, 1 / 7, tmpC);
    if(r.j&&!elevated){
      const lip=buckets('curb');
      strip(lip,-hw-.85,-hw+.12,.095,1/3,1/3);
      wall(lip,-hw+.12,0,.095);
    }
    if(!r.j&&!elevated){
      for(const sign of [1,-1]){
        if(sign<0&&r.o)continue;
        const i=sign===1?f.n-1:0,j=i-sign;
        const x=f.pts[2*i],z=f.pts[2*i+1],width=circleAt(x,z);
        if(!width)continue;
        const dx=x-f.pts[2*j],dz=z-f.pts[2*j+1],L=Math.hypot(dx,dz);
        const back=width/2+1.5;
        if(L<back+1)continue;
        const paint=buckets('yieldMark'),left=r.o?-hw:0;
        for(let a=left+.55;a<hw-.32;a+=.78){
          const b=paint.vc;
          for(const [side,dist] of [[a-.28,back],[a+.28,back],[a,back+.83]])
            paint.vert(X(x-(dx*dist+dz*side)/L),yAt(i)+.035*kv,Z(z+(dx*side-dz*dist)/L),0,1,0,0,0);
          paint.i.push(b,b+1,b+2);
        }
      }
    }
    if(!r.j&&!elevated && /^(residential|living_street|unclassified|secondary|tertiary|primary)$/.test(r.h)){
      const lip=buckets('curb');
      for(const side of [-1,1]){
        // Model neighborhood paths on the existing concrete batch. Leave
        // junction mouths clear and respect explicit side exclusions.
        const length=f.cum[f.n-1],trim=Math.max(5,hw+1.7);
        const walk=r.sidewalk??'both';
        if(length>2*trim+3&&!r.b&&!r.tunnel&&['yes','both',side>0?'right':'left'].includes(walk)){
          const verge=curbStreet(r)?1.85:1.05;
          // Keep sidewalk centrelines in world coordinates, shared by both travel directions.
          const path=[];
          (f.walks??=[]).push(path);
          let prev=-1;
          for(let j=1;j<f.n;j++){
            const a=f.cum[j-1],b=f.cum[j];
            if(b<=trim||a>=length-trim||b<=a)continue;
            const row=d=>{
              const t=(d-a)/(b-a),start=lip.vc;
              for(const width of (side>0?[verge,verge+1.55]:[verge+1.55,verge])){
                const off=i=>side*(hw*sc[i]+width)*f.m[i];
                const x=i=>pts[2*i]+f.nx[i]*off(i),z=i=>pts[2*i+1]+f.nz[i]*off(i);
                lip.vert(X(x(j-1)*(1-t)+x(j)*t),yAt(j-1)*(1-t)+yAt(j)*t+.055*kv,Z(z(j-1)*(1-t)+z(j)*t),0,1,0,width/3,d/3);
              }
              const mid=i=>side*(hw*sc[i]+verge+.775)*f.m[i];
              const mx=i=>pts[2*i]+f.nx[i]*mid(i),mz=i=>pts[2*i+1]+f.nz[i]*mid(i);
              path.push(X(mx(j-1)*(1-t)+mx(j)*t),yAt(j-1)*(1-t)+yAt(j)*t+.055*kv,Z(mz(j-1)*(1-t)+mz(j)*t));
              if(prev>=0)lip.quad(prev);
              prev=start;
            };
            if(prev<0)row(Math.max(a,trim));
            row(Math.min(b,length-trim));
          }
        }
        const edge=hw*side;
        if(r.curbStart||r.curbEnd){
          const start=r.curbStart||0,finish=length-(r.curbEnd||0);
          let previous=-1;
          for(let i=1;i<f.n&&finish>start;i++){
            const a=f.cum[i-1],b=f.cum[i];
            if(b<=start||a>=finish||a>=b)continue;
            const row=d=>{
              const t=(d-a)/(b-a),idx=lip.vc;
              for(const off of [edge-.15,edge+.15]){
                const x=j=>pts[j*2]+f.nx[j]*off*f.m[j]*sc[j];
                const z=j=>pts[j*2+1]+f.nz[j]*off*f.m[j]*sc[j];
                lip.vert(X(x(i-1)*(1-t)+x(i)*t),yAt(i-1)*(1-t)+yAt(i)*t+.065*kv,Z(z(i-1)*(1-t)+z(i)*t),0,1,0,off/3,d/3);
              }
              if(previous>=0)lip.quad(previous);
              previous=idx;
            };
            if(previous<0)row(Math.max(start,a));
            row(Math.min(finish,b));
          }
          continue;
        }
        strip(lip,edge-.15,edge+.15,.065,1/3,1/3);
        wall(lip,edge-side*.15,-.03,.066);
      }
    }
    // Free exploration can continue along a local verge past the last slab.
    if(!f.walks?.length&&!r.tunnel&&!r.t&&!r.j&&/^(residential|living_street|unclassified|tertiary|secondary|primary)$/.test(r.h)){
      f.walks=[-1,1].map(side=>{
        const path=[];
        for(let i=0;i<f.n;i++){
          const d=side*(hw*sc[i]+.82)*f.m[i];
          path.push(X(pts[2*i]+d*f.nx[i]),yAt(i)+.055*kv,Z(pts[2*i+1]+d*f.nz[i]));
        }
        return path;
      });
    }
    if (elevated && !isBridge) {
      const dk = buckets('deck'), bm = buckets('berm');
      wall(dk, hw + 0.25, 0, 0.85); wall(dk, -hw - 0.25, 0, 0.85);
      for (const sg of [1, -1]) {
        const b = bm.vc, off = (hw + 0.25) * sg;
        for (let i = 0; i < f.n; i++) {
          const x = X(f.pts[2 * i] + f.nx[i] * edge(off,i)), z = Z(f.pts[2 * i + 1] + f.nz[i] * edge(off,i)), y = yAt(i);
          bm.vert(x, y, z, f.nx[i] * sg, 0, f.nz[i] * sg, f.cum[i] / 6, 0);
          bm.vert(x, baseY, z, f.nx[i] * sg, 0, f.nz[i] * sg, f.cum[i] / 6, 1);
          if (i) bm.quad(b + 2 * (i - 1));
        }
      }
    }
    if (raised) {
      const dk = buckets('deck');
      // Inside faces close the transparent gap under each parapet when seen from traffic.
      wall(dk, hw, 0, .9); wall(dk, -hw, 0, .9);
      wall(dk, hw + 0.25, -1.7, 0.9); wall(dk, -hw - 0.25, -1.7, 0.9);
      strip(dk, hw, hw + 0.25, 0.9, 0, 0); strip(dk, -hw - 0.25, -hw, 0.9, 0, 0);
      const un = buckets('under'), b = un.vc;
      for (let i = 0; i < f.n; i++) {
        const x = f.pts[2 * i], z = f.pts[2 * i + 1], y = yAt(i) - 1.7 * kv;
        un.vert(X(x + f.nx[i] * edge((hw + 0.25),i)), y, Z(z + f.nz[i] * edge((hw + 0.25),i)), 0, -1, 0, 0, 0);
        un.vert(X(x - f.nx[i] * edge((hw + 0.25),i)), y, Z(z - f.nz[i] * edge((hw + 0.25),i)), 0, -1, 0, 0, 0);
        if (i) un.quad(b + 2 * (i - 1));
      }
      /* precast I-girders under the deck (TxDOT Tx-girder look): two dark beams read from below / from the side */
      if (w > 7) { const gx = hw * 0.55; wall(un, gx, -2.55, -1.72); wall(un, -gx, -2.55, -1.72); }
      let next = 12;
      for (let i = 0; i < f.n; i++) if (f.cum[i] >= next && ys[i] > 3.2) {
        next = f.cum[i] + 34;
        buckets.piers.push([f.pts[2 * i], f.pts[2 * i + 1], ys[i] + cls.y - 1.7, Math.atan2(-f.nz[i], f.nx[i]), w * sc[i]]);
      }
    }
    stats.ways++;
  }

  function makeBucketSet() {
    const map = new Map();
    const get = (chunkKey) => (name) => {
      const key = chunkKey + '|' + name;
      let b = map.get(key); if (!b) { b = new Bucket(name === 'surface'); b.mat = name; map.set(key, b); }
      return b;
    };
    return { map, get, piers: [] };
  }

  async function flush(set, group, tileNet) {
    // Release staging arrays as each GPU buffer is built. Yield between
    // groups so the entire freeway network does not occupy one browser task.
    let deadline=performance.now()+8;
    for (const [key,b] of set.map) {
      set.map.delete(key);
      if(performance.now()>deadline){
        await new Promise(resolve=>setTimeout(resolve,0));
        deadline=performance.now()+8;
      }
      if (!b.i.length) continue;
      const mesh = new THREE.Mesh(b.geometry(), mats[b.mat]);
      mesh.receiveShadow = b.mat === 'surface' || b.mat === 'deck';
      mesh.castShadow = b.mat === 'deck' || b.mat === 'under';
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      if (PAINT[b.mat]) { mesh.userData.paint = true; paint.add(mesh); mesh.visible = false; }
      stats.tris += b.i.length / 3;
      group.add(mesh);
    }
    if (set.piers.length) {
      /* multi-column bents: wide freeway decks stand on 2–3 round columns under a hammerhead cap, ramps on one */
      const nCol = (w) => (w > 22 ? 3 : w > 12.5 ? 2 : 1);
      const safe=clearPiers(set.piers,tileNet||net);
      const C=safe.reduce((sum,row)=>sum+row.length,0);
      if(!C)return;
      const im = new THREE.InstancedMesh(pierGeo, mats.pier, set.piers.length), ic = new THREE.InstancedMesh(colGeo, mats.pier, C);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), t = new THREE.Vector3();
      let j = 0, jc = 0, pierIndex=0;
      for (const [x, z, top, ang, w] of set.piers) {
        const offsets=safe[pierIndex++];if(!offsets.length)continue;
        q.setFromAxisAngle(up, ang);
        const colH = Math.max(0.5, top - 1.2), n = nCol(w), d = n === 1 ? Math.min(2.0, 1.1 + w * 0.06) : 1.25;
        const cx = Math.cos(ang), cz = -Math.sin(ang);
        for (const o of offsets) {
          /* columns run 16 m below grade: hidden by flat ground, they reach the bottom of bayou cuts (houston-terrain) */
          t.set(X(x + cx * o), baseY - 16 * kv, Z(z + cz * o)); s.set(d * k, (colH + 16) * kv, d * k); m4.compose(t, q, s); ic.setMatrixAt(jc++, m4);
        }
        t.set(X(x), baseY + colH * kv, Z(z)); s.set(w * 0.9 * k, 1.2 * kv, 1.9 * k); m4.compose(t, q, s); im.setMatrixAt(j++, m4);
      }
      im.count=j;ic.count=jc;
      for (const m of [im, ic]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); }
    }
  }

  /* the two one-way carriageways of a divided road are separate OSM ways and often carry different width/lanes tags,
     so one side drew wider than the other: pair them (same name, opposite direction, side by side) and give both the
     wider width and the larger lane count. Mutates the records, so traffic, routing and streetlights see the same lanes. */
  function harmonizeDivided(roads) {
    const G = 150, grid = new Map(), ow = [];
    const lanesOf = r=>Math.abs(directionalLanes(r));
    for (const r of roads) {
      if (!r.o || r.o === '0' || r.o === 'no' || r.t || !r.p || r.p.length < 4 || !(r.n || r.r)) continue;
      if (!/^(motorway|trunk|primary|secondary|tertiary)$/.test(r.h)) continue;
      const n = r.p.length / 2, i = Math.max(0, Math.min(n - 2, (n - 1) >> 1)), sg = r.o === '-1' ? -1 : 1;
      const mx = (r.p[2 * i] + r.p[2 * i + 2]) / 2, mz = (r.p[2 * i + 1] + r.p[2 * i + 3]) / 2;
      let dx = (r.p[2 * i + 2] - r.p[2 * i]) * sg, dz = (r.p[2 * i + 3] - r.p[2 * i + 1]) * sg; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const e = { r, mx, mz, dx, dz, sg, key: r.h + '|' + (r.n || r.r), w0: r.w || 7, l0: lanesOf(r) };
      ow.push(e);
      const k = Math.floor(mx / G) + ',' + Math.floor(mz / G); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(e);
    }
    const segDist = (r, sg, x, z, ux, uz) => {
      let best = 1e9;
      for (let j = 0; j + 3 < r.p.length; j += 2) {
        const ax = r.p[j], az = r.p[j + 1], ex = r.p[j + 2] - ax, ez = r.p[j + 3] - az, L2 = ex * ex + ez * ez || 1;
        if (((ex * ux + ez * uz) * sg) / Math.sqrt(L2) > -0.75) continue; /* must run the opposite way here */
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
        const d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (d < best) best = d;
      }
      return best;
    };
    for (const a of ow) {
      const gx = Math.floor(a.mx / G), gz = Math.floor(a.mz / G); let pick = null, pd = 45;
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) for (const b of grid.get((gx + ox) + ',' + (gz + oz)) || []) {
        if (b === a || b.key !== a.key) continue;
        const d = segDist(b.r, b.sg, a.mx, a.mz, a.dx, a.dz); if (d < pd) { pd = d; pick = b; }
      }
      if (!pick) continue;
      /* only even out genuine mismatches between twin carriageways (≤ one lane apart); a much narrower or wider
         neighbour is a ramp, frontage or collector road and keeps its own width */
      const wa = a.w0, wb = pick.w0; /* original widths, so chained pairs never widen more than one lane */
      if (Math.min(wa, wb) < 5 || Math.abs(wa - wb) > 3.6 || Math.max(wa, wb) / Math.min(wa, wb) > 1.5) continue;
      if(a.l0!==pick.l0)continue;
      const W = Math.max(wa, wb), Ln = Math.max(a.l0, pick.l0);
      for (const e of [a, pick]) { e.r.w = Math.max(e.r.w || 7, W); e.r.l = Math.max(lanesOf(e.r), Ln); }
    }
  }

  /* consecutive OSM ways of one road often carry different widths (3–7 m apart on 7,000+ joints), so edge and lane lines
     jumped sideways where two ways meet: both ends at a plain joint take the mean width and blend back over a taper */
  function taperEnds(roads) {
    const isOw = (r) => !!r.o && r.o !== '0' && r.o !== 'no', ends = new Map();
    const ok = (r) => r.p && r.p.length >= 4 && !r.t;
    const add = (x, z, r) => { const kk = nodeKey(x, z); let a = ends.get(kk); if (!a) ends.set(kk, (a = [])); a.push(r); };
    for (const r of roads) if (ok(r)) { const n = r.p.length; add(r.p[0], r.p[1], r); add(r.p[n - 2], r.p[n - 1], r); }
    // Clear raised curb strips across actual cross streets, keeping bends intact.
    for(const ways of ends.values()){
      if(ways.length<3)continue;
      for(const way of ways){
        if(!/^(residential|living_street|unclassified|secondary|tertiary|primary)$/.test(way.h))continue;
        for(const i of [0,way.p.length-2]){
          if(ends.get(nodeKey(way.p[i],way.p[i+1]))!==ways)continue;
          let clearance=0;
          for(const cross of ways)if(cross!==way&&!cross.b&&!cross.tunnel)
            clearance=Math.max(clearance,(cross.w||7)*.5+.4);
          way[i?'curbEnd':'curbStart']=clearance;
        }
      }
    }
    alignStripes(roads,ends,nodeKey);
    joinDecks(ends);
    const endW = (r, x, z) => {
      const a = ends.get(nodeKey(x, z)); if (!a || a.length !== 2) return 0;
      const o = a[0] === r ? a[1] : a[0]; if (o === r || isOw(o) !== isOw(r)) return 0;
      const w0 = r.w || 7, w1 = o.w || 7, d = Math.abs(w0 - w1);
      return d > 0.3 && d < 12 ? (w0 + w1) / 2 : 0;
    };
    for (const r of roads) if (ok(r)) { const n = r.p.length; r.wa = r.startDeckWidth || endW(r, r.p[0], r.p[1]); r.wb = r.endDeckWidth || endW(r, r.p[n - 2], r.p[n - 1]); }
  }

  async function build(roads, heights, group, tileNet) {
    let budget = slice;
    harmonizeDivided(roads);
    taperEnds(roads);
    const set = makeBucketSet();
    let t0 = performance.now();
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (!r.p || r.p.length < 4 || r.t) continue;
      const e = heights ? heights.ends[i] : { d: deckH(r) };
      const prof = profile(r, e, heights ? heights.H : null);
      const cx = Math.floor(r.p[0] / CHUNK), cz = Math.floor(r.p[1] / CHUNK);
      const bk = set.get(cx + ',' + cz); bk.piers = set.piers; bk.major = !tileNet; bk.tileNet = tileNet;
      if(r.j&&!prof){for(const arc of circleArcs(r))emitWay(arc,null,bk)}
      else emitWay(r, prof, bk);
      if (performance.now() - t0 > budget) {
        const w0 = performance.now(); await new Promise((res) => setTimeout(res, 0)); t0 = performance.now();
        /* slow device (long frames between slices): build more per slice so loading isn't stretched over minutes */
        budget = Math.max(slice, Math.min(eco?16:32, (t0 - w0) * 0.6));
      }
    }
    await flush(set, group, tileNet);
  }

  const majorGroup = new THREE.Group(); root.add(majorGroup);
  const ready = fetch(base + 'roads-major.json').then((r) => r.json()).then(async (d) => {
    alignRoads(d.roads);
    await build(d.roads, solveHeights(d.roads), majorGroup);
    return stats;
  });

  const tiles = new Map(),retryAt=new Map();
  /* streamed minor/local ways (same frames as the meshes) so traffic can drive every street */
  const tileNets = new Map(), tileListeners = [];
  function onTile(fn) { tileListeners.push(fn); for (const [id, ways] of tileNets) fn('add', id, ways); }
  let index = null;
  const indexReady = fetch(base + 'tiles/index.json').then((r) => r.json()).then((d) => { index = d; index.sets = {}; for (const [kk, v] of Object.entries(d.layers)) index.sets[kk] = new Set(v); }).catch(() => null);
  const RADIUS = { minor: eco?5400:7400, local: eco?3450:5100 };
  function releaseTile(g){g.traverse((o) => { paint.delete(o); if(o.isInstancedMesh)o.dispose();if(o.userData.parked){o.material.dispose();return;} if (o.geometry && o.geometry !== pierGeo && !o.userData.sharedOak) o.geometry.dispose(); });}
  let busy = false, latestX, latestZ;
  /** Curbs are only needed nearby. Lane paint is part of the road material. */
  function lod(camX, camZ, camDist) {

    // Keep all routing geometry. Only draw regional road chunks that can
    // contribute at street height, expanding coverage as the camera climbs.
    if(eco){
      const reach=Math.max(5000*k,camDist*4);
      for(const mesh of majorGroup.children){
        if(mesh.userData.paint||mesh.isInstancedMesh)continue;
        const bs=mesh.geometry.boundingSphere;
        const dx=bs.center.x-camX,dz=bs.center.z-camZ;
        const r=reach+bs.radius+(mesh.visible?250*k:0);
        mesh.visible=dx*dx+dz*dz<r*r;
      }
    }
    const lim = (camDist < 2800 * k ? 1600 : 0) * k;
    for (const m of paint) {
      const bs = m.geometry.boundingSphere;
      const dx=bs.center.x-camX,dz=bs.center.z-camZ,r=lim+bs.radius+(m.visible?120:0);
      m.visible=lim>0 && dx*dx+dz*dz<r*r;
    }
  }
  /* pinned world points (route corridor): tiles near them are never evicted by camera moves */
  let planPins=[],tourPins=[],pins=[];
  update.setTourPins=p=>{tourPins=p||[];pins=planPins.concat(tourPins)};
  update.setPins = (p) => { planPins=p||[];pins=planPins.concat(tourPins); };
  async function update(camX, camZ, camDist = 0) {
    lod(camX, camZ, camDist);
    latestX=camX;latestZ=camZ;
    if (!index || busy) return;
    busy = true;
    try {
      const mx = (camX - offset) / k + offset, mz = (camZ - offset) / k + offset, T = index.tile;
      for (const layer of (mx<-7000&&mx>-11000&&mz>0&&mz<4000?['minor','local']:['local','minor'])) {
        const R = RADIUS[layer], r = Math.ceil(R / T + .2);
        const tx0 = Math.floor(mx / T), tz0 = Math.floor(mz / T);
        const want = [];
        for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
          const key = (tx0 + dx) + '_' + (tz0 + dz);
          const d = ((tx0 + dx + 0.5) * T - mx)**2 + ((tz0 + dz + 0.5) * T - mz)**2;
          if (d < (R + T * 0.7)**2 && index.sets[layer].has(key) && !tiles.has(layer + key) && !(retryAt.get(layer+key)>performance.now())) want.push([d, key]);
        }
        want.sort((a, b) => a[0] - b[0]);
        /* Load more local tiles near the camera so suburb streets get traffic sooner */
        for (const [, key] of want.slice(0, eco?2:3)) {
          if(Math.hypot(latestX-camX,latestZ-camZ)>T*k)return;
          const d = await fetch(base + 'tiles/' + layer + '/' + key + '.json',typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(8500)}:{}).then((x) => x.ok===false?null:x.json()).catch(() => null);
          if(Math.hypot(latestX-camX,latestZ-camZ)>T*k)return;
          const tnet = [];
          if(!Array.isArray(d?.roads)){
            retryAt.set(layer+key,performance.now()+12000);
            continue;
          }
          const g=new THREE.Group();
          try {
          retryAt.delete(layer+key);
          if(layer==='minor'&&/^(?:-3|-2|-1|0|1)_(?:-2|-1|0|1)$/.test(key)&&Math.abs(k-1)<.01){
            const addDetail=mesh=>{
              if(!mesh)return;
              g.add(mesh);
              if(mesh.userData.oakLocations)g.add(streetOaks(mesh.userData.oakLocations));
              if(!mesh.userData.sharedOak)mesh.geometry.addEventListener('dispose',()=>mesh.material.dispose());
            };
            if(key==='-3_0')addDetail(uptown(d.roads));
            addDetail(uptown(d.roads,false,eco));
            const curb=curbBays(d.roads).filter(car=>clearBay(car,window.HTS_LIGHTS2?.onPave)).filter(({x,z})=>!window.HTS_OSM_CITY?.occupied?.(x,z,2.7));
            const parked=parkedCars(curb.slice(0,eco?48:120));
            if(parked)g.add(parked);
          }
          alignRoads(d.roads);
          const heights=d.roads.some(r=>r.b||r.y>0)?solveHeights(d.roads):null;
          await build(d.roads, heights, g, tnet);
          } catch(error) {
            releaseTile(g);
            retryAt.set(layer+key,performance.now()+12000);
            console.warn('Road tile',layer,key,error);
            continue;
          }
          root.add(g);
          tiles.set(layer+key,{g,layer,key});
          tileNets.set(layer+key,tnet);
          for(const fn of tileListeners)fn('add',layer+key,tnet);
          stats.tiles++;
        }
        for (const [id, t] of tiles) {
          if (t.layer !== layer) continue;
          const [ax, az] = t.key.split('_').map(Number);
          if (Math.hypot((ax + 0.5) * T - mx, (az + 0.5) * T - mz) > R + T*1.04
            && !pins.some(([px, pz]) => Math.hypot((ax + 0.5) * T - ((px - offset) / k + offset), (az + 0.5) * T - ((pz - offset) / k + offset)) < R + T*.85)) {
            releaseTile(t.g);
            root.remove(t.g); tiles.delete(id);
            if (tileNets.delete(id)) for (const fn of tileListeners) fn('drop', id);
          }
        }
      }
    } finally { busy = false; }
  }

  return { root, ready, indexReady, update, stats, materials: mats, heightAt, net, onTile };
}
