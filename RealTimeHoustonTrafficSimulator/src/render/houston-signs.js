import {postedMph,alignRoads} from './road-alignment.js';
import {pavement,corner,upstream} from './sign-clearance.js';
import {circleAt} from './roundabouts.js';
/**
 * Houston road signage from the real OSM network (true scale, metres).
 * - Green freeway guide signs on cantilever posts at every exit (motorway_link leaving a
 *   motorway), reading "EXIT" + the named road the ramp leads to.
 * - Route shields (I-45, US-59 …) beside freeways about every 2.5 km.
 * - Green street-name blades on posts at intersections of named streets (from streamed tiles).
 * Signs are built lazily near the camera and capped, so they cost a few hundred draw calls at most.
 */
import * as THREE from 'three';

const texCache = new Map();
const matCache = new Map(); /* texture key → { mat, ref } — signs share one material per face instead of one per mesh */
function signTex(lines, kind) {
  const key = kind + '|' + lines.join('|');
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  const W = kind === 'blade' ? 256 : 256, H = kind === 'blade' ? 48 : kind === 'shield' ? 128 : 128;
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (kind === 'welcome') {
    const W2 = 256, H2 = 128; c.width = W2; c.height = H2;
    const g2 = c.getContext('2d');
    const gr = g2.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, '#efe6d2'); gr.addColorStop(1, '#d9cdb2');
    g2.fillStyle = gr; g2.fillRect(0, 0, W2, H2);
    g2.strokeStyle = '#7a5a3a'; g2.lineWidth = 6; g2.strokeRect(5, 5, W2 - 10, H2 - 10);
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillStyle = '#5b4632'; g2.font = 'italic 20px Georgia, serif'; g2.fillText(lines[1] || 'Welcome to', W2 / 2, 30);
    g2.fillStyle = '#1f3d2b'; g2.font = 'bold 40px Georgia, serif'; g2.fillText(lines[0].toUpperCase(), W2 / 2, 70, W2 - 24);
    g2.fillStyle = '#5b4632'; g2.font = 'bold 16px Georgia, serif'; g2.fillText('TEXAS  \u2605', W2 / 2, 104);
  } else if (kind === 'stop') {
    const W2 = 128; c.width = c.height = W2;
    const g2 = c.getContext('2d');
    const oct = (r, fill) => { g2.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g2.lineTo(64 + r * Math.cos(a), 64 + r * Math.sin(a)); } g2.closePath(); g2.fillStyle = fill; g2.fill(); };
    oct(68, '#951723'); oct(66, '#fffefa'); oct(61, '#c41023');
    g2.fillStyle = '#ffffff'; g2.font = 'bold 44px Arial, sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('STOP', 64, 65, 102);
  } else if (kind === 'speed') {
    const W2 = 96, H2 = 128; c.width = W2*2; c.height = H2*2;
    const g2 = c.getContext('2d'); g2.scale(2,2);
    g2.fillStyle = '#f6f6f2'; g2.fillRect(0, 0, W2, H2);
    g2.strokeStyle = '#111'; g2.lineWidth = 4; g2.strokeRect(5, 5, W2 - 10, H2 - 10);
    g2.fillStyle = '#111'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.font = 'bold 18px Arial, sans-serif'; g2.fillText('SPEED', 48, 24); g2.fillText('LIMIT', 48, 44);
    g2.font = 'bold 54px Arial, sans-serif'; g2.fillText(lines[0], 48, 90);
  } else if (kind === 'shield') {
    const isI = /^I[- ]?\d/.test(lines[0]);
    g.fillStyle = isI ? '#1d4fa0' : '#ffffff'; g.fillRect(0, 0, W, H);
    if (isI) { g.fillStyle = '#c8202c'; g.fillRect(0, 0, W, 30); }
    g.strokeStyle = isI ? '#ffffff' : '#111'; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12);
    g.fillStyle = isI ? '#ffffff' : '#111'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(lines[0].replace(/^(I|US|SH|TX|FM|Beltway|BW)[- ]?/i, ''), W / 2, H / 2 + (isI ? 12 : 4), W - 30);
  } else {
    g.fillStyle = kind==='blade'?'#006348':'#106b3a'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f2f2ee'; g.lineWidth = kind === 'blade' ? 2 : 5; g.beginPath();g.roundRect(3,3,W-6,H-6,5);g.stroke();
    g.fillStyle = '#f7f7f2'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (kind === 'blade') { g.font = '600 33px Arial, sans-serif'; g.fillText(lines[0], W / 2, H / 2 + 1, W - 20); }
    else {
      g.font = 'bold 22px Arial, sans-serif'; g.fillStyle = '#f2c230'; g.fillText(lines[0], W / 2, 24, W - 20);
      g.fillStyle = '#f7f7f2'; g.font = 'bold 34px Arial, sans-serif'; g.fillText(lines[1] || '', W / 2, 74, W - 20);
      if (lines[2]) { g.font = '20px Arial, sans-serif'; g.fillText(lines[2], W / 2, 108, W - 20); }
    }
  }
  if (kind !== 'blade') { const gg = c.getContext('2d'); gg.fillStyle = '#878b8f'; gg.fillRect(0, 0, 3, 3); } /* back-of-sign aluminium (sampled by the back face UVs) */
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

const nodeKey = (x, z) => `${Math.round(x * 0.5)},${Math.round(z * 0.5)}`;
const shortName = (n) => String(n || '').replace(/\bStreet\b/g, 'St').replace(/\bAvenue\b/g, 'Ave').replace(/\bBoulevard\b/g, 'Blvd').replace(/\bDrive\b/g, 'Dr').replace(/\bRoad\b/g, 'Rd').replace(/\bParkway\b/g, 'Pkwy').replace(/\bFreeway\b/g, 'Fwy').replace(/\bNorth\b/g, 'N').replace(/\bSouth\b/g, 'S').replace(/\bEast\b/g, 'E').replace(/\bWest\b/g, 'W');

/** Pure planner (testable): exit signs + shields from the major network. */
export function planFreewaySigns(roads) {
  const byNode = new Map();
  const add = (k, r, end) => { let a = byNode.get(k); if (!a) byNode.set(k, (a = [])); a.push({ r, end }); };
  for (const r of roads) { const p = r.p; if (!p || p.length < 4) continue; add(nodeKey(p[0], p[1]), r, 0); add(nodeKey(p[p.length - 2], p[p.length - 1]), r, 1); }
  const exits = [], shields = [];
  for (const r of roads) {
    if (r.h !== 'motorway_link' || !r.p || r.p.length < 4) continue;
    const p = r.p, k0 = nodeKey(p[0], p[1]);
    const from = (byNode.get(k0) || []).find(o=>o.end&&o.r.h==='motorway');
    if (!from) continue;
    /* follow the ramp (≤ 6 hops) to the first named non-link road */
    let cur = r, dest = null;
    for (let hop = 0; hop < 6 && cur; hop++) {
      const q = cur.p, kk = nodeKey(q[q.length - 2], q[q.length - 1]);
      const nxt = (byNode.get(kk) || []).map((o) => o.r).filter((o) => o !== cur);
      const named = nxt.find((o) => !/_link$/.test(o.h) && (o.n || o.r));
      if (named) { dest = named; break; }
      cur = nxt.find((o) => /_link$/.test(o.h)) || null;
    }
    if (!dest) continue;
    const nasa=/NASA Bypass/i.test(dest.n||'')&&/I[ -]?45/.test(from.r.r||'');
    const label=nasa?'NASA Bypass':shortName(dest.n||dest.r).slice(0,24);
    const sub=nasa?'Space Center Houston':(dest.r&&dest.n?dest.r.split(';')[0]:'');
    const near=upstream(from.r,65,byNode,nodeKey);
    const advance=upstream(from.r,402,byNode,nodeKey);
    if(near)exits.push({...near,text:['EXIT',label,sub]});
    if(advance)exits.push({...advance,text:['EXIT   ¼ MILE',label,sub],advance:true});
  }
  const seen = new Map();
  for (const r of roads) {
    if (r.h !== 'motorway' || !r.r || r.b || !r.p || r.p.length < 4) continue;
    const ref = r.r.split(';')[0].trim();
    const p = r.p, cx = p[0], cz = p[1];
    const list = seen.get(ref) || []; if (list.some(([x, z]) => Math.hypot(x - cx, z - cz) < 2500)) continue;
    list.push([cx, cz]); seen.set(ref, list);
    const dx = p[2] - p[0], dz = p[3] - p[1], L = Math.hypot(dx, dz) || 1;
    shields.push({ x: cx, z: cz, ux: dx / L, uz: dz / L, w: r.w, ref });
  }
  return { exits, shields };
}


export const speedFor=postedMph;

export function planSpeedSigns(roads,every=1400,blocked=pavement(roads)){
 const out=[],zones=new Map(),buckets=new Map();
 // Prefer locations just beyond a zone change or through intersection.
 for(const r of roads){
   const p=r.p,limit=postedMph(r);
   if(!limit||r.b||r.y||r.t||r.tunnel||r.j||r.h.endsWith('_link'))continue;
   for(const i of [0,p.length-2]){
     const key=nodeKey(p[i],p[i+1]);
     let list=zones.get(key);
     if(!list)zones.set(key,list=[]);
     list.push({limit,name:r.r||r.n});
   }
 }
 const candidates=[];
 for(const r of roads){
   const mph=postedMph(r),p=r.p;
   if(!mph||r.b||r.y||r.t||r.tunnel||r.j||r.h.endsWith('_link'))continue;
   const freeway=r.h==='motorway',w=Math.max(r.w||8,r.wa||0,r.wb||0);
   const edge=freeway?4.8:3.95;
   const spacing=Math.max(100,every)*(freeway?1.6:1),margin=freeway?40:24;
   const total=p.length-2;
   for(const dir of (r.o===-1||r.o==='-1'?[-1]:r.o&&r.o!=='no'&&r.o!=='0'?[1]:[1,-1])){
     const start=dir===1?0:total;
     const connected=zones.get(nodeKey(p[start],p[start+1]))||[];
     const change=connected.some(s=>s.name&&s.name===(r.r||r.n)&&s.limit!==mph);
     let length=0;
     for(let j=2;j<p.length;j+=2)length+=Math.hypot(p[j]-p[j-2],p[j+1]-p[j-1]);
     if(length<2*margin)continue;
     let distance=0,next=margin;
     for(let i=start;i>=0&&i<=total;i+=dir*2){
       const j=i+dir*2;if(j<0||j>total)break;
       const dx=p[j]-p[i],dz=p[j+1]-p[i+1],len=Math.hypot(dx,dz);
       if(len>=9&&distance+len>=next){
         const ux=dx/len,uz=dz/len;
         for(let d=Math.max(4,next-distance);d<=len-4&&distance+d<=length-margin;d+=Math.min(20,spacing)){
           const x=p[i]+ux*d,z=p[i+1]+uz*d,off=w/2+edge;
           const px=x-uz*off,pz=z+ux*off;
           if(blocked(px,pz)||blocked(px-ux*6,pz-uz*6)||blocked(px+ux*6,pz+uz*6))continue;
           candidates.push({x,z,ux,uz,w,edge,mph:String(mph),id:r.id,spacing,ref:r.r||r.n||r.id,priority:change?2:connected.length>2?1:0});
           next=distance+d+spacing;d+=spacing-Math.min(20,spacing);
         }
       }
       distance+=len;
     }
   }
 }
 candidates.sort((a,b)=>b.priority-a.priority);
 for(const s of candidates){
   const list=buckets.get(s.ref)||[];
   if(list.some(t=>t.ux*s.ux+t.uz*s.uz>.72&&(t.x-s.x)**2+(t.z-s.z)**2<(t.mph===s.mph?s.spacing:65)**2))continue;
   list.push(s);buckets.set(s.ref,list);out.push(s);
 }
 return out;
}
/* Houston-area cities / suburbs (city-hall area, WGS84) for "Welcome to …" monument signs */
export const SUBURBS = [
  ['Katy', 29.7858, -95.8245], ['Sugar Land', 29.6197, -95.6349], ['Missouri City', 29.6186, -95.5377], ['Stafford', 29.6161, -95.5577],
  ['Pearland', 29.5636, -95.2860], ['Friendswood', 29.5294, -95.2010], ['League City', 29.5075, -95.0950], ['Webster', 29.5377, -95.1183],
  ['Pasadena', 29.6911, -95.2091], ['Deer Park', 29.7052, -95.1238], ['La Porte', 29.6658, -95.0194], ['Baytown', 29.7355, -94.9774],
  ['Seabrook', 29.5641, -95.0255], ['Kemah', 29.5427, -95.0205], ['South Houston', 29.6630, -95.2355], ['Galena Park', 29.7336, -95.2302],
  ['Jacinto City', 29.7675, -95.2335], ['Bellaire', 29.7058, -95.4588], ['West University Place', 29.7180, -95.4338], ['Humble', 29.9988, -95.2622],
  ['Kingwood', 30.0499, -95.1846], ['Atascocita', 29.9988, -95.1766], ['Spring', 30.0799, -95.4172], ['The Woodlands', 30.1658, -95.4613],
  ['Conroe', 30.3119, -95.4561], ['Tomball', 30.0972, -95.6161], ['Cypress', 29.9691, -95.6972], ['Jersey Village', 29.8877, -95.5638],
  ['Richmond', 29.5822, -95.7608], ['Rosenberg', 29.5572, -95.8086], ['Fulshear', 29.6930, -95.8999], ['Bunker Hill Village', 29.7677, -95.5297],
  ['Hedwig Village', 29.7777, -95.5191], ['Piney Point Village', 29.7600, -95.5180], ['Spring Valley Village', 29.7897, -95.5033], ['Hunters Creek Village', 29.7705, -95.4966],
  ['Channelview', 29.7761, -95.1146], ['Aldine', 29.9325, -95.3802], ['Mont Belvieu', 29.8477, -94.8910], ['Clear Lake', 29.5630, -95.1177],
];
export function planWelcome(roads, suburbs = SUBURBS) {
  const out = [];
  for (const [name, lat, lng] of suburbs) {
    const x = (lng + 95.3698) * 111320 * Math.cos(29.7604 * Math.PI / 180), z = -(lat - 29.7604) * 110574;
    let best = null, bd = 2600 * 2600;
    for (const r of roads) {
      if ((r.h !== 'primary' && r.h !== 'trunk') || r.b || r.y > 0) continue;
      const p = r.p;
      if (Math.abs(p[0] - x) > 9000 || Math.abs(p[1] - z) > 9000) continue;
      for (let i = 2; i < p.length; i += 2) {
        const d = (p[i] - x) ** 2 + (p[i + 1] - z) ** 2;
        if (d < bd) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz); if (L > 2) { bd = d; best = { x: p[i], z: p[i + 1], ux: dx / L, uz: dz / L, w: r.w || 10 }; } }
      }
    }
    if (best) out.push({ ...best, name });
  }
  return out;
}
const RANK = { motorway: 6, motorway_link: 5, trunk: 5, trunk_link: 4, primary: 4, primary_link: 3, secondary: 3, secondary_link: 2, tertiary: 2, tertiary_link: 2, residential: 1, unclassified: 1, living_street: 0, service: 0 };

export function createHoustonSigns({ parent, roadsMajorUrl = '/data/houston/roads-major.json', base = '/data/houston/', radius = 3200, maxSigns = 160, maxBlades = 240, maxStops = 145 }) {
  const root = new THREE.Group(); root.name = 'houston-signs'; parent.add(root);
  const postMat = new THREE.MeshLambertMaterial({ color: 0x8b8f93 });
  const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1, 6); postGeo.translate(0, 0.5, 0);
  const bigPostGeo = new THREE.CylinderGeometry(0.2, 0.24, 1, 8); bigPostGeo.translate(0, 0.5, 0);
  const armGeo = new THREE.BoxGeometry(1, 0.25, 0.25);
  const panelGeo = new THREE.PlaneGeometry(1, 1);
  /* one-sided signs: front face + plain aluminium back in a single geometry (no mirrored text from behind, no extra draw) */
  const backedGeo = (() => {
    const f = new THREE.PlaneGeometry(1, 1), b = new THREE.PlaneGeometry(1, 1);
    b.rotateY(Math.PI); b.translate(0, 0, -0.02);
    const uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.004, 0.996);
    const g = new THREE.BufferGeometry(), n = f.attributes.position.count;
    for (const a of ['position', 'normal', 'uv']) {
      const A = f.attributes[a].array, B = b.attributes[a].array, o = new Float32Array(A.length + B.length);
      o.set(A); o.set(B, A.length); g.setAttribute(a, new THREE.BufferAttribute(o, f.attributes[a].itemSize));
    }
    g.setIndex([...f.index.array, ...[...b.index.array].map((i) => i + n)]);
    return g;
  })();
  const monoGeo = new THREE.BoxGeometry(1, 1, 1); monoGeo.translate(0, 0.5, 0);
  const monoMat = new THREE.MeshLambertMaterial({ color: 0x9a6b4f });
  /* every pole is one instanced draw (was one mesh per sign) */
  const CAP = 900;
  const poles = new THREE.InstancedMesh(postGeo, postMat, CAP), bigPoles = new THREE.InstancedMesh(bigPostGeo, postMat, 260);
  for (const im of [poles, bigPoles]) { im.count = 0; im.frustumCulled = false; root.add(im); }
  let plan = null; const live = new Map(); const blades = new Map(); const bladeTiles = new Set();
  let majorNodes = null; let polesDirty = true;
  let mainPaved=()=>false;
  const speedCells=new Map();
  const cell=(x,z)=>Math.floor(x/1600)*10000+Math.floor(z/1600);
  const controls=[], controlled=new Set();
  const ready = Promise.all([fetch(roadsMajorUrl).then(r=>r.json()),fetch(base+'signals.json').then(r=>r.json()).catch(()=>null)]).then(([d,lights])=>{
    for(const [x,z] of lights?.s||[])controlled.add(nodeKey(x,z));
    alignRoads(d.roads);mainPaved=pavement(d.roads);
    plan = planFreewaySigns(d.roads);
    plan.speed = planSpeedSigns(d.roads,900,mainPaved);
    for(const [i,s] of plan.speed.entries()){
      const k=cell(s.x,s.z);
      if(!speedCells.has(k))speedCells.set(k,[]);
      speedCells.get(k).push(i);
    }
    plan.welcome = planWelcome(d.roads);
    majorNodes = new Map();
    for (const r of d.roads) { if (!r.n || r.b || r.y > 0) continue; const p = r.p; for (let i = 0; i < p.length; i += 2) majorNodes.set(nodeKey(p[i], p[i + 1]), r); }
    return plan;
  });

  function faceMat(key, lines, kind) {
    let m = matCache.get(key);
    if (!m) {
      const tex = signTex(lines, kind);
      /* retroreflective sheeting: faint self-glow at night so signs read under headlights / streetlights */
      const two = kind === 'blade';
      m = { mat: new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, side: two ? THREE.DoubleSide : THREE.FrontSide, alphaTest: kind === 'stop' ? 0.5 : 0 }), ref: 0, tex: kind + '|' + lines.join('|') };
      // Flip UV on rear faces so road names read correctly from both sides.
      if(two)m.mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
          'vec2 readableUV=gl_FrontFacing?vMapUv:vec2(1.-vMapUv.x,vMapUv.y); diffuseColor*=texture2D(map,readableUV);')
          .replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=diffuseColor.rgb;');
      };
      m.mat.userData.signKey = key;
      matCache.set(key, m);
    }
    m.ref++;
    return m.mat;
  }
  function panel(lines, kind, w, h, x, y, z, yaw) {
    const m = new THREE.Mesh(kind === 'blade' ? panelGeo : backedGeo, faceMat(kind + '|' + lines.join('|'), lines, kind));
    m.scale.set(w, h, 1); m.position.set(x, y, z); m.rotation.y = yaw; return m;
  }
  function addPole(g, x, z, h, big) { (g.userData.poles || (g.userData.poles = [])).push([x, z, h, big ? 1 : 0]); polesDirty = true; }

  function makeExit(s) {
    const g = new THREE.Group();
    const nx=-s.uz,nz=s.ux,off=s.w/2+2.8;
    const px=s.x+nx*off,pz=s.z+nz*off;
    const deck=window.HTS_ROADS2?.heightAt?.(s.x,s.z,s.deck)||s.deck||0;
    const yaw=Math.atan2(s.ux,s.uz)+Math.PI,H=deck+7.9;
    addPole(g,px,pz,H,true);
    const arm=new THREE.Mesh(armGeo,postMat);
    arm.scale.set(9,1,1);arm.position.set(px-nx*4.5,H-.35,pz-nz*4.5);
    arm.rotation.y=Math.atan2(-nz,nx);g.add(arm);
    g.add(panel(s.text,'guide',8,3.65,px-nx*5,H+.7,pz-nz*5,yaw));
    return g;
  }
  function makeShield(s) {
    const g = new THREE.Group();
    const nx = -s.uz, nz = s.ux, off = s.w / 2 + 3, x = s.x + nx * off, z = s.z + nz * off;
    addPole(g, x, z, 3.2, false);
    g.add(panel([s.ref], 'shield', 1.8, 1.8, x, 3.6, z, Math.atan2(s.ux, s.uz) + Math.PI));
    return g;
  }
  function makeSpeed(s) {
    const g = new THREE.Group();
    const nx = -s.uz, nz = s.ux, off = s.w / 2 + s.edge, x = s.x + nx * off, z = s.z + nz * off;
    addPole(g, x, z, 2.6, false);
    g.add(panel([s.mph], 'speed', 0.9, 1.2, x, 2.75, z, Math.atan2(s.ux, s.uz) + Math.PI));
    return g;
  }
  function makeWelcome(s) {
    const g = new THREE.Group();
    const nx = -s.uz, nz = s.ux, off = s.w / 2 + 7, x = s.x + nx * off, z = s.z + nz * off, yaw = Math.atan2(s.ux, s.uz) + Math.PI;
    const base = new THREE.Mesh(monoGeo, monoMat); base.scale.set(5.4, 0.7, 0.9); base.position.set(x, 0, z); base.rotation.y = yaw; g.add(base);
    const wall = new THREE.Mesh(monoGeo, monoMat); wall.scale.set(4.8, 2.6, 0.6); wall.position.set(x, 0.7, z); wall.rotation.y = yaw; g.add(wall);
    const f = panel([s.name], 'welcome', 4.2, 2.1, x, 2.0, z, yaw);
    f.position.x -= Math.sin(yaw) * -0.32; f.position.z -= Math.cos(yaw) * -0.32;
    g.add(f);
    return g;
  }
  function makeBlade(b) {
    const g = new THREE.Group();
    if (b.stop) {
      addPole(g, b.x, b.z, 3.13, false);
      g.add(panel(['STOP'], 'stop', 0.84, 0.84, b.x, 1.92, b.z, b.syaw));
      g.add(panel([b.a], 'blade', 2.4, 0.42, b.x, 3.04, b.z, b.yaw));
      g.add(panel([b.b], 'blade', 2.4, 0.42, b.x, 2.6, b.z, b.yaw + Math.PI / 2));
      g.userData.h = 3.2;
      return g;
    }
    addPole(g, b.x, b.z, 3.4, false);
    g.add(panel([b.a], 'blade', 2.6, 0.48, b.x, 3.55, b.z, b.yaw));
    g.add(panel([b.b], 'blade', 2.6, 0.48, b.x, 3.05, b.z, b.yaw + Math.PI / 2));
    return g;
  }
  const dummy = new THREE.Object3D();
  function rebuildPoles() {
    polesDirty = false;
    let n = 0, nb = 0;
    const put = (x, z, h, big) => {
      const im = big ? bigPoles : poles, i = big ? nb : n;
      if (i >= (big ? 260 : CAP)) return;
      dummy.position.set(x, 0, z); dummy.scale.set(1, h, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      if (big) nb++; else n++;
    };
    for (const g of live.values()) for (const p of g.userData.poles || []) put(p[0], p[1], p[2], p[3]);
    for (const o of blades.values()) if (o.g) for (const p of o.g.userData.poles || []) put(p[0], p[1], p[2], p[3]);
    poles.count = n; bigPoles.count = nb;
    poles.instanceMatrix.needsUpdate = bigPoles.instanceMatrix.needsUpdate = true;
  }
  /* release materials (and their canvas textures once nothing uses them) — keeps GPU memory flat on long drives */
  const dispose = (g) => {
    polesDirty = true;
    g.traverse((o) => {
      if (!o.isMesh || (o.geometry !== panelGeo && o.geometry !== backedGeo)) return;
      const k = o.material.userData.signKey, m = matCache.get(k);
      if (m && --m.ref <= 0 && matCache.size > 220) {
        m.mat.dispose(); matCache.delete(k);
        const t = texCache.get(m.tex); if (t) { t.dispose(); texCache.delete(m.tex); }
      }
    });
  };

  async function loadBlades(key) {
    const [d, dm] = await Promise.all([
      fetch(base + 'tiles/local/' + key + '.json').then((r) => r.json()).catch(() => null),
      fetch(base + 'tiles/minor/' + key + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const ends = new Map(), through = new Map(), out = [];
    const roads = [...((d && d.roads) || []), ...((dm && dm.roads) || [])];
    for (const r of roads) {
      const p = r.p;
      for (let i = 2; i < p.length - 2; i += 2) { const k = nodeKey(p[i], p[i + 1]); if (!through.has(k)) through.set(k, r); }
      if (!r.n) continue;
      for (const [i, j] of [[0, 2], [p.length - 2, p.length - 4]]) {
        if (j < 0 || j >= p.length) continue;
        const k = nodeKey(p[i], p[i + 1]); let a = ends.get(k); if (!a) ends.set(k, (a = [])); a.push({ r, x: p[i], z: p[i + 1], ux: p[j] - p[i], uz: p[j + 1] - p[i + 1] });
      }
    }
    const localPaved=pavement(roads);
    const blocked=(x,z)=>localPaved(x,z)||mainPaved(x,z)||window.HTS_LIGHTS2?.onPave?.(x,z,.3);
    for (const [k, a] of ends) {
      const u = a.find((o) => o.r.n);
      if (!u) continue;
      /* the cross street: another way ending here, a street passing through this node, or a major arterial */
      const vEnd = a.find((o) => o.r.n && o.r.n !== u.r.n);
      const t = through.get(k), maj = majorNodes && majorNodes.get(k);
      const v = vEnd ? vEnd.r : (t && t.n && t.n !== u.r.n ? t : (maj && maj.n !== u.r.n ? maj : null));
      if (!v) continue;
      const L = Math.hypot(u.ux, u.uz) || 1;
      const ru = RANK[u.r.h] ?? 1, rv = RANK[v.h] ?? 1;
      /* two-way stop: the minor approach yields to the busier street (or the T-junction stem yields to the through street) */
      let signal=false;
      for(let i=-12;i<=12&&!signal;i+=2)for(let j=-12;j<=12;j+=2)
        if(controlled.has(nodeKey(u.x+i,u.z+j))){signal=true;break;}
      const stop = !circleAt(u.x,u.z) && !signal && ru <= 2 && (rv > ru || (!vEnd && v !== maj && rv >= ru) || v === maj);
      if(stop) controls.push({x:u.x,z:u.z,tx:-u.ux/L,tz:-u.uz/L,name:u.r.n});
      const point=corner(u,v.w||7,blocked);
      if(!point)continue;
      out.push({
        ...point,
        a: shortName(u.r.n).slice(0, 20), b: shortName(v.n).slice(0, 20), yaw: Math.atan2(u.ux, u.uz) + Math.PI / 2,
        stop, syaw: Math.atan2(u.ux, u.uz),
      });
    }
    return out;
  }

  let busy = false, lastNf = -1;
  async function update(camX, camZ, camDist) {
    if (!plan || busy) return;
    busy = true;
    try {
      const show = camDist < 2600;
      root.visible = camDist < 6000;
      const nf = Math.round((+window._nightF || 0) * 20) / 20;
      if (nf !== lastNf) { lastNf = nf; for (const m of matCache.values()) m.mat.emissiveIntensity = nf * 0.32; }
      const want = [];
      for (const [i, s] of plan.exits.entries()) { const d = Math.hypot(s.x - camX, s.z - camZ); if (d < radius) want.push([d, 'e' + i, s]); }
      for (const [i, s] of plan.shields.entries()) { const d = Math.hypot(s.x - camX, s.z - camZ); if (d < radius) want.push([d, 's' + i, s]); }
      for (const [i, s] of plan.welcome.entries()) { const d = Math.hypot(s.x - camX, s.z - camZ); if (d < 2400) want.push([d * 0.5, 'w' + i, s]); }
      if(show){
        const key=cell(camX,camZ);
        for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
          const ids=speedCells.get(key+x*10000+z);
          if(!ids)continue;
          for(const i of ids){
            const s=plan.speed[i],d=(s.x-camX)**2+(s.z-camZ)**2;
            if(d<1600**2)want.push([Math.sqrt(d)+40,'v'+i,s]);
          }
        }
      }
      want.sort((a, b) => a[0] - b[0]);
      // Recheck after nearby streets stream in, including speed and welcome signs.
      for(let i=want.length-1;i>=0;i--){
        const [,id,s]=want[i],kind=id[0];
        const off=s.w/2+({e:2.8,w:7,s:3,v:s.edge}[kind]);
        const x=s.x-s.uz*off,z=s.z+s.ux*off;
        if(mainPaved(x,z)||window.HTS_LIGHTS2?.onPave?.(x,z,null))want.splice(i,1);
      }
      const keep = new Set(want.slice(0, maxSigns).map((w) => w[1]));
      for (const [id, g] of live) if (!keep.has(id)) { dispose(g); root.remove(g); live.delete(id); }
      for (const [, id, s] of want.slice(0, maxSigns)) if (!live.has(id)) { const g = id[0] === 'e' ? makeExit(s) : id[0] === 's' ? makeShield(s) : id[0] === 'w' ? makeWelcome(s) : makeSpeed(s); live.set(id, g); root.add(g); polesDirty = true; }
      /* street blades + stop signs only when fairly close */
      const T = 4000, key = Math.floor(camX / T) + '_' + Math.floor(camZ / T);
      if (show && !bladeTiles.has(key)) { bladeTiles.add(key); for (const b of await loadBlades(key)) blades.set(b.x.toFixed(0) + ',' + b.z.toFixed(0), { b, g: null }); }
      const bw = [];
      for (const [id, o] of blades) { const d = Math.hypot(o.b.x - camX, o.b.z - camZ); if (show && d < 1400) bw.push([d, id, o]); else if (o.g) { dispose(o.g); root.remove(o.g); o.g = null; } }
      bw.sort((a, b) => a[0] - b[0]);
      let ns = 0;
      bw.forEach(([, , o], i) => {
        const ok = i < maxBlades && !window.HTS_LIGHTS2?.onPave?.(o.b.x,o.b.z,.3) && (!o.b.stop || ns++ < maxStops);
        if (ok) { if (!o.g) { o.g = makeBlade(o.b); root.add(o.g); polesDirty = true; } } else if (o.g) { dispose(o.g); root.remove(o.g); o.g = null; }
      });
      if (polesDirty) rebuildPoles();
    } finally { busy = false; }
  }
  const counts = () => {
    let b = 0, st = 0, sp = 0;
    for (const o of blades.values()) if (o.g) { b++; if (o.b.stop) st++; }
    let wl = 0;
    for (const id of live.keys()) { if (id[0] === 'v') sp++; if (id[0] === 'w') wl++; }
    return { exits: plan ? plan.exits.length : 0, shields: plan ? plan.shields.length : 0, speedPlan: plan ? plan.speed.length : 0, live: live.size, speed: sp, welcome: wl, welcomePlan: plan ? plan.welcome.length : 0, blades: b, stops: st, mats: matCache.size };
  };
  return { root, controls, ready, update, get counts() { return counts(); } };
}
