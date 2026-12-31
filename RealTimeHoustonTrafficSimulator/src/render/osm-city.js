import {tcSection,graniteMaterial,gables} from './tc-energy.js';
import {williamsPlan} from './williams.js';
import {urbanStyle} from './houston-neighborhoods.js';
import {frontStyle,drawFronts} from './houston-fronts.js';
import {roofFinish} from './roof-finish.js';
/**
 * Real-world 3D city fabric from OpenStreetMap (Simple 3D Buildings).
 * Footprints sit at their true map position/size; heights use one uniform
 * vertical scale so the skyline keeps real relative proportions.
 * Buildings are merged into a few draw calls per spatial chunk + facade class,
 * built in time slices so loading never freezes camera movement.
 */
import * as THREE from 'three';

const CHUNK = 520;
const reflectedSkyTint=new THREE.Color(0xc6d6df);
const GLASS = ['#6f8fae', '#58789a', '#7e98ac', '#4d6680', '#8ea4b4', '#62778a', '#9aa9b4'];
const STONE = ['#c8bca6', '#b6a990', '#d2c8b4', '#a89a84', '#bdb4a4', '#9c958a', '#d8d0c0', '#b39a84', '#8e5446', '#a6aeb3', '#e2ded6', '#7d8790', '#b7704f', '#cfc6b0'];
const LOW = ['#c4b296', '#9a5a44', '#e4ddd0', '#8f8a84', '#b26b4c', '#d9cfb8', '#6f7880', '#a88566', '#c9c3bb', '#7c5b48', '#e8e2d6', '#9fa8ad', '#b8845e', '#5f6a72', '#cdb69a', '#8a4c3c'];
const ROOF = ['#73767b', '#86888b', '#64686e', '#93948f', '#7a746c', '#5b5f63'];

function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }

function facadeCanvas(kind, night, bays, floors,houston) {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  if(houston && kind!=='glass'){drawFronts(x,kind,night,hash);return c;}
  const bw = S / bays, fh = S / floors;
  if (night) {
    /* Soft slate wash — Google-Maps night massing, not pure black voids */
    x.fillStyle = '#222b37'; x.fillRect(0, 0, S, S);
    const wash = x.createLinearGradient(0, 0, 0, S);
    wash.addColorStop(0, 'rgba(255,200,140,0.08)');
    wash.addColorStop(1, 'rgba(80,110,140,0.05)');
    x.fillStyle = wash; x.fillRect(0, 0, S, S);
  } else {
    x.fillStyle = kind === 'glass' ? '#c9d3dc' : kind === 'stone' ? '#f1ece2' : '#efe8dc';
    x.fillRect(0, 0, S, S);
  }
  if (night) { x.shadowColor = 'rgba(255,190,110,0.45)'; x.shadowBlur = 2; }
  for (let f = 0; f < floors; f++) {
    for (let b = 0; b < bays; b++) {
      const r = hash(f * 97 + b * 13 + (kind === 'glass' ? 7 : kind === 'stone' ? 11 : 3));
      let wx, wy, ww, wh;
      if (kind === 'glass') { wx = b * bw + 2; ww = bw - 4; wy = f * fh + fh * 0.18; wh = fh * 0.78; }
      else if (kind === 'stone') { wx = b * bw + bw * 0.2; ww = bw * 0.6; wy = f * fh + fh * 0.22; wh = fh * 0.58; }
      else { wx = b * bw + bw * 0.26; ww = bw * 0.48; wy = f * fh + fh * 0.28; wh = fh * 0.48; }
      if (night) {
        /* evening occupancy: whole floors stay lit (offices, cleaning crews), the rest scattered — towers read
           as cool LED offices, low-rise/apartments as warm homes */
        const floorLit = hash(f * 17 + (kind === 'glass' ? 3 : 5)) < (kind === 'low' ? 0.38 : 0.3);
        const litP = kind === 'low' ? 0.34 : kind === 'glass' ? 0.42 : 0.36;
        if ((floorLit && r < litP) || r < 0.04) {
          const warm = hash(f * 31 + b * 7) < (kind === 'glass' ? 0.3 : 0.75);
          x.fillStyle = warm ? '#ffd296' : '#e4ecf4';
          x.globalAlpha = 0.36 + hash(f + b * 101) * 0.25;
          x.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
          x.globalAlpha = 1;
        }
      } else {
        if (kind === 'glass') {
          const g = x.createLinearGradient(0, wy, 0, wy + wh);
          const t = 0.71 + r * 0.22;
          g.addColorStop(0, `rgba(${Math.round(150 * t)},${Math.round(176 * t)},${Math.round(200 * t)},1)`);
          g.addColorStop(1, `rgba(${Math.round(70 * t)},${Math.round(88 * t)},${Math.round(108 * t)},1)`);
          x.fillStyle = g;
        } else {
          x.fillStyle = r < 0.12 ? '#6b737c' : '#434b55';
        }
        x.fillRect(wx, wy, ww, wh);
        if(kind==='glass'){
          x.fillStyle='rgba(14,23,32,.48)';x.fillRect(wx,wy,ww,2);
          x.fillStyle='rgba(176,190,196,.23)';x.fillRect(wx+ww/2,wy,1.6,wh);
          if(r<.21){x.fillStyle='rgba(183,172,149,.27)';x.fillRect(wx,wy,ww,wh*.48);}
        }
        if (kind !== 'glass') { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(wx - 1, wy + wh, ww + 2, 2); }
      }
    }
    if (!night && kind === 'glass') { x.fillStyle = 'rgba(40,52,64,0.55)'; x.fillRect(0, f * fh, S, fh * 0.14); }
  }
  if (night) x.shadowBlur = 0;
  if (!night && kind === 'glass') {
    x.fillStyle = 'rgba(168,184,192,0.28)';
    for (let b = 0; b <= bays; b++) x.fillRect(b * bw - 1, 0, 2, S);
  }
  return c;
}

function tex(canvas, aniso) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso || 4;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function makeMaterials(aniso,houston) {
  const spec = { glass: [8, 8], stone: [8, 8], low: [8, 8] };
  const out = {};
  for (const k of Object.keys(spec)) {
    const [bays, floors] = spec[k];
    const map = tex(facadeCanvas(k, false, bays, floors,houston), aniso);
    const em = tex(facadeCanvas(k, true, bays, floors,houston), aniso);
    out[k] = new THREE.MeshLambertMaterial({
      map, emissiveMap: em, emissive: new THREE.Color(k === 'glass' ? 0xe8c898 : 0xe0b878),
      emissiveIntensity: 0, vertexColors: true,
    });
    out[k].userData._shin = 0;
    // Glass already has a tinted texture. Soften the second tint in linear space.
    if(houston&&k==='glass')out[k].color.setRGB(1.25,1.22,1.18);
    if(houston&&k!=='glass')out[k].userData.nightStrength=.52;
  }
  if(houston){
    const sheet=document.createElement('canvas');sheet.width=sheet.height=256;
    const ctx=sheet.getContext('2d');
    ctx.fillStyle='#35404a';ctx.fillRect(0,0,256,256);
    for(let i=0;i<8;i++){
      ctx.fillStyle='#212b31';ctx.fillRect(0,i*32,256,6);
      ctx.fillStyle='#bdbab0';ctx.fillRect(i*32,0,4,256);
      ctx.fillStyle='#e5e1d4';ctx.fillRect(0,i*32+20,256,12);
      ctx.fillStyle='#858886';ctx.fillRect(0,i*32+17,256,2);
    }
    out.garage=new THREE.MeshLambertMaterial({map:tex(sheet,aniso)});
  }
  // Integrate structural details into the facade pass. No offset strips or
  // coplanar faces. Fade to mean area coverage before the grid undersamples.
  out.glass.customProgramCacheKey=()=> 'filtered-facade-v1';
  out.glass.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 towerTrim; varying vec4 vTowerTrim;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vTowerTrim=towerTrim;`);
    shader.fragmentShader=`varying vec4 vTowerTrim;
      float towerCoverage(float coord,float width){
        float footprint=max(fwidth(coord),.0001);
        float d=abs(fract(coord)-.5);
        float overlap=clamp((width+footprint)*.5-d,0.,min(width,footprint));
        return mix(overlap/footprint,width,smoothstep(.22,.78,footprint));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float ribMask=towerCoverage(vTowerTrim.x,abs(vTowerTrim.z));
      float bandMask=towerCoverage(vTowerTrim.y,max(0.,vTowerTrim.w));
      float trimMask=max(ribMask,bandMask);
      vec3 ribColor=vTowerTrim.z<0.?vec3(.59,.54,.46):vec3(.24,.275,.30);
      diffuseColor.rgb=mix(diffuseColor.rgb,ribColor,ribMask);
      diffuseColor.rgb*=1.-.39*bandMask;
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance*=vTowerTrim.w<0.?0.:1.-.92*trimMask;
    `);
  };
  out.roof = new THREE.MeshLambertMaterial({ vertexColors: true, map:roofFinish() });
  return out;
}

class Bucket {
  constructor() { this.trim = []; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.v = 0; this.tri = []; }
}

const _c = new THREE.Color();
const _box = new THREE.Box3();
const _hit = new THREE.Vector3();

function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

/**
 * @param {object} o
 * @param {string} o.cityId
 * @param {(lat:number,lng:number)=>{x:number,z:number}} o.geoToWorld
 * @param {THREE.Object3D} o.parent
 * @param {number} o.hScale   world units per real metre (vertical)
 * @param {number} o.unitsPerMetre  world units per metre on the ground (for window bay sizing)
 * @param {(x:number,z:number,r:number)=>boolean} [o.blocked]  skip parcels on sim roads / water
 * @param {{x:number,z:number,r:number}[]} [o.skipNear]  hand-modelled landmarks
 * @param {{n:string,d:string,x?:number,z?:number}[]} [o.landmarks]  info cards for real towers
 * @param {number} [o.aniso]
 */
export async function buildingPack(id) {
  const url = `/data/cities/${id}/buildings.json?r=11`;
  for(const cache of ['force-cache','reload']){
    try {
      const r=await fetch(url,{cache});
      if(!r.ok)throw new Error('Building map HTTP '+r.status);
      const pack=await r.json();
      if(pack?.v!==2||!pack.buildings?.length||!Array.isArray(pack.buildings))throw new Error('Invalid building data');
      return pack;
    } catch(e) { if(cache==='reload')throw e; }
  }
}
export async function loadOsmCity(o) {
  const pack=o.pack || await buildingPack(o.cityId);
  const [oLat, oLng] = pack.origin, q = pack.q || 1e-5;
  const hs = o.hScale;
  const chunkSz = (o.unitsPerMetre || 0.13) > 0.5 ? CHUNK * 4 : CHUNK;
  const floorW = 3.5 * hs; /* one storey in world units */
  const bayW = Math.max(floorW * 0.85, 3.2 * (o.unitsPerMetre || 0.13)); /* keep windows near real proportion */
  const houston=o.cityId==='houston';
  const mats = makeMaterials(o.aniso,houston);
  const cool=new THREE.Color('#c6d1d6'),limestone=new THREE.Color('#eadac4');
  const buckets = new Map();
  const picks = [];
  const centroids = [];
  /* footprint grid of every built building (AABB) — tour helicopters / props must never land inside one */
  const OCC = 128, occ = new Map();
  const lmByName = new Map();
  for (const L of o.landmarks || []) lmByName.set(norm(L.n), L);
  const skip = o.skipNear || [];
  const geoLm = (o.landmarks || []).filter((L) => Number.isFinite(L.x));
  const lmBest = new Map();

  function bucket(cls, x, z) {
    const k = cls + ':' + Math.floor(x / chunkSz) + ':' + Math.floor(z / chunkSz);
    let b = buckets.get(k);
    if (!b) { b = new Bucket(); b.cls = cls; buckets.set(k, b); }
    return b;
  }
  function ringWorld(arr) {
    const pts = [];
    for (let i = 0; i + 1 < arr.length; i += 2) {
      const w = o.geoToWorld(oLat + arr[i] * q, oLng + arr[i + 1] * q);
      if (!Number.isFinite(w.x) || !Number.isFinite(w.z)) return null;
      const prev = pts[pts.length - 1];
      if (prev && Math.abs(prev.x - w.x) < 1e-4 && Math.abs(prev.y - w.z) < 1e-4) continue;
      pts.push(new THREE.Vector2(w.x, w.z));
    }
    return pts.length >= 3 ? pts : null;
  }
  function area(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; } return s / 2; }
  function polygonCentroid(pts) {
    let crossSum=0,cx=0,cz=0;
    for(let i=0;i<pts.length;i++){
      const a=pts[i],b=pts[(i+1)%pts.length],cross=a.x*b.y-b.x*a.y;
      crossSum+=cross;cx+=(a.x+b.x)*cross;cz+=(a.y+b.y)*cross;
    }
    return Math.abs(crossSum)>1e-6?{x:cx/(3*crossSum),z:cz/(3*crossSum)}:{x:0,z:0};
  }

  function walls(B, pts, outwardSign, y0, y1, rgb, uOff, trim=null, style=null, top=null) {
    let acc = uOff;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dz = b.y - a.y, len = Math.hypot(dx, dz);
      if (len < 1e-3) continue;
      let nx = dz / len * outwardSign, nz = -dx / len * outwardSign;
      const v = B.v;
      const t=top?top[i]:a,u=top?top[(i+1)%pts.length]:b;
      let ny=0;
      if(top){
        ny=((a.x-t.x)*nx+(a.y-t.y)*nz)/(y1-y0);
        const length=Math.hypot(1,ny);nx/=length;ny/=length;nz/=length;
      }
      B.p.push(a.x,y0,a.y,b.x,y0,b.y,u.x,y1,u.y,t.x,y1,t.y);
      const shade=trim?.williams?(len<1.97*hs?.135:len<2.15*hs?.46:1):1;
      for (let k = 0; k < 4; k++) { B.n.push(nx, ny, nz); B.c.push(rgb[0]*shade,rgb[1]*shade,rgb[2]*shade); }
      let u0 = acc / (bayW * 8), u1 = (acc + len) / (bayW * 8), v0 = y0 / (floorW * 8), v1 = y1 / (floorW * 8);
      if(trim?.williams){
        u0=0;u1=Math.max(1,Math.round(len/(2.24*hs)))/8;
        v0=y0/(4.18*hs*8);v1=y1/(4.18*hs*8);
      }
      if(style!==null){
        const low=B.cls==='low', rows=low?4:13, total=low?16:26;
        const levels=Math.max(1,Math.min(rows,Math.round((y1-y0)/floorW)));
        v0=(style*rows+.01)/total;v1=(style*rows+levels-.01)/total;
        u0=Math.round(u0*8)/8;
        u1=u0+Math.max(1,Math.round(len/bayW))/8;
      }
      B.u.push(u0, v0, u1, v0, u1, v1, u0, v1);
      if(B.cls==='glass'){
        const count=trim&&len>=6*hs?Math.max(1,Math.round(len/trim.pitch)):0;
        const fraction=count?Math.min(.14,trim.width*count/len)*(trim.chase?-1:1):0;
        const levels=trim?(y1-y0)/trim.interval:0;
        const band=trim?.williams&&shade<.2?-1:trim?trim.band/trim.interval:0;
        B.trim.push(0,.5,fraction,band,count,.5,fraction,band,
                    count,.5+levels,fraction,band,0,.5+levels,fraction,band);
      }
      /* winding: triangle (a0,b0,b1) faces (-dz,dx) */
      const facesPlain = (-dz * nx + dx * nz) > 0;
      if (facesPlain) B.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
      else B.i.push(v, v + 2, v + 1, v, v + 3, v + 2);
      B.v += 4;
      acc += len;
    }
  }
  function roof(B, outer, holes, y, rgb) {
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(outer, holes); } catch { return; }
    const all = outer.concat(...holes);
    const v = B.v;
    for (const p of all) { B.p.push(p.x, y, p.y); B.n.push(0, 1, 0); B.u.push(p.x,p.y); B.c.push(rgb[0], rgb[1], rgb[2]); }
    for (const t of tris) {
      const a = all[t[0]], b = all[t[1]], c = all[t[2]];
      const cy = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y);
      if (cy > 0) B.i.push(v + t[0], v + t[1], v + t[2]); else B.i.push(v + t[0], v + t[2], v + t[1]);
    }
    B.v += all.length;
  }

  /* bases first, so raised parts (min_height > 0) can be checked against something to stand on */
  const list = pack.buildings.slice().sort((a, b) => (a[1] > 0) - (b[1] > 0));
  const baseGrid = new Map(), BG = 60, bgKey = (x, z) => Math.floor(x / BG) + ',' + Math.floor(z / BG);
  const supported = (cx, cz, y0) => {
    const a = baseGrid.get(bgKey(cx, cz)); if (!a) return false;
    for (const b of a) if (cx >= b.minX && cx <= b.maxX && cz >= b.minZ && cz <= b.maxZ && b.y1 >= y0 - 3 * hs) return true;
    return false;
  };
  const tiers=new Map([[38,0],[197,38],[226,197],[233,226],[250,233],[261,250],[274,261]]);
  let crown=null,entry=null;
  let built = 0, sliceT = performance.now();
  const rej = { ring: 0, tiny: 0, skip: 0, blocked: 0, area: 0, floating: 0 };
  for (let bi = 0; bi < list.length; bi++) {
    if (performance.now() - sliceT > 10) { await new Promise((res) => setTimeout(res, 0)); sliceT = performance.now(); }
    const [hM, mhM, col, roofCol, osmName, ringArr, holesArr] = list[bi];
    if(houston&&o.customMidway&&['Diving Ball Farris Wheel','Diving Bell Ferris Wheel','Aquatic Carousel'].includes(osmName)){rej.skip++;continue;}
    if(o.customVenues && (osmName==="Daikin Park"||osmName==="Toyota Center")){rej.skip++;continue;}
    const complex=houston&&col==='#7792ad'&&Math.abs(ringArr[0]+2310)<65&&Math.abs(ringArr[1]+9150)<70;
    const williams=complex&&tiers.has(hM);
    const tc=houston&&tcSection(hM,ringArr,col);
    const name = tc?'TC Energy Center':osmName || (williams?'Williams Tower':'');
    const outer = williams?williamsPlan(o.geoToWorld(29.737265,-95.46133),hM,hs):ringWorld(ringArr);
    if (!outer) { rej.ring++; continue; }
    const footprintCenter=polygonCentroid(outer);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of outer) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minZ) minZ = p.y; if (p.y > maxZ) maxZ = p.y; }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, rad = Math.hypot(maxX - minX, maxZ - minZ) / 2;
    if (rad < 0.35) { rej.tiny++; continue; }
    let near = false;
    for (const s of skip) if (Math.hypot(cx - s.x, cz - s.z) < s.r) { near = true; break; }
    if (near) { rej.skip++; continue; }
    if (o.blocked && o.blocked(cx, cz, rad)) { rej.blocked++; continue; }
    const holes = (holesArr || []).map(ringWorld).filter(Boolean);
    const sa = area(outer);
    if (Math.abs(sa) < 0.08) { rej.area++; continue; }
    const y0 = williams?Math.max(.03,tiers.get(hM)*hs):mhM * hs + 0.03, y1 = Math.max(y0 + 0.6, hM * hs);
    if (mhM > 2 && !supported(cx, cz, y0)) { rej.floating++; continue; }
    if (mhM <= 2) { for (let gx = Math.floor(minX / BG); gx <= Math.floor(maxX / BG); gx++) for (let gz = Math.floor(minZ / BG); gz <= Math.floor(maxZ / BG); gz++) { const kk = gx + ',' + gz; let a = baseGrid.get(kk); if (!a) baseGrid.set(kk, (a = [])); a.push({ minX, maxX, minZ, maxZ, y1 }); } }
    const seed = (ringArr[0] * 7919 + ringArr[1] * 104729) | 0;
    const rv = hash(seed);
    if(tc&&!mats.granite)mats.granite=graniteMaterial(tex,o.aniso);
    const cls = tc?'granite':complex?'glass':houston&&/garage|parking/i.test(name)?'garage':hM >= 45 ? 'glass' : hM >= 13 ? 'stone' : 'low';
    const pal = cls === 'glass' ? GLASS : cls === 'stone' ? STONE : LOW;
    _c.set(col || pal[Math.floor(rv * pal.length)]);
    if (col) _c.lerp(new THREE.Color(pal[Math.floor(rv * pal.length)]), 0.25);
    _c.offsetHSL((hash(seed + 5) - 0.5) * 0.04, (hash(seed + 6) - 0.5) * 0.12, (hash(seed + 7) - 0.5) * 0.1);
    const chase=/JPMorgan Chase Tower/i.test(name);
    const wells=/Wells Fargo Plaza/i.test(name);
    if(complex)_c.set(hM<=38?'#586775':hM>250?'#9bb4c3':'#839fb5');
    if(wells)_c.set('#388b87');
    if(name==='609 Main')_c.set('#74abc5');
    if(name==='Bank of America Tower')_c.set('#6799a7');
    if(houston&&cls==='glass'){
      if(!complex&&!col&&!wells&&name!=='609 Main'&&name!=='Bank of America Tower'){
        const tones=['#408ecd','#a1c6d6','#d6b599','#7c909f','#eddac4','#538a94','#c39479'];
        _c.set(tones[Math.floor(rv*tones.length)%tones.length]);
      }
      _c.lerp(reflectedSkyTint,.055);
    }
    if(tc)_c.set('#f5ece1');
    if(chase)_c.set('#ded9cc');
    const k = 0.9 + hash(seed + 1) * 0.2;
    const span=Math.max(maxX-minX,maxZ-minZ)/hs;
    const front=houston&&!tc&&cls!=='glass'&&cls!=='garage'?urbanStyle(oLat+ringArr[0]*q,oLng+ringArr[1]*q,cls,span,name,rv,frontStyle(cls,name,span,rv)):null;
    if(front!==null){
      _c.lerp(front===1?cool:limestone,front===1?.56:.28);
    }
    const wall = [_c.r * k, _c.g * k, _c.b * k];
    _c.set(roofCol || ROOF[Math.floor(hash(seed + 2) * ROOF.length)]);
    const rc = [_c.r, _c.g, _c.b];
    const B = bucket(cls, cx, cz);
    const outSign = sa > 0 ? 1 : -1;
    const uOff = Math.floor(hash(seed + 3) * 8) * bayW;
    const trim=chase?{pitch:3.35*hs,width:.47*hs,interval:4.12*hs,band:.24*hs,chase:true}:
      wells?{pitch:2.1*hs,width:.14*hs,interval:4.1*hs,band:.19*hs}:
      name==='Bank of America Tower'?{pitch:2.7*hs,width:.21*hs,interval:4*hs,band:.25*hs}:complex?{williams:true,pitch:1.65*hs,width:.13*hs,interval:4.18*hs,band:.13*hs}:hM>=70?{
      pitch:bayW*(rv<.5?2:3),width:hs*(rv<.5?.38:.27),
      interval:floorW*(3+Math.floor(rv*4)),
      band:hs*.58,chase
    }:null;
    const R=bucket('roof',cx,cz);
    const startWall=B.v,startRoof=R.v;
    const stepped=tc&&hM>40;
    if(stepped)gables({h:hM,hs,ring:outer,sign:outSign,B,R,walls,roof});
    const peak=williams&&hM===274;
    if(!peak&&!stepped)walls(B, outer, outSign, y0, y1, wall, williams?0:uOff, trim,front);
    if(complex&&hM===28&&ringArr[0]===-2336)entry={cx,z:maxZ};
    if(peak){
      crown={cx,cz,y:y1};
      // Sloped glass trapezoids with a small flat lantern seat.
      const top=outer.map(a=>new THREE.Vector2(cx+(a.x-cx)*.15,cz+(a.y-cz)*.15));
      const eave=269.4*hs;
      walls(B,outer,outSign,y0,eave,[.092,.112,.13],0,trim);
      walls(B,outer,outSign,eave,y1,[.16,.18,.19],0,null,null,top);
      outer.splice(0,outer.length,...top);
    }
    for (const h of holes) walls(B, h, area(h) > 0 ? -1 : 1, y0, y1, wall, uOff,null,front);
    if(!stepped)roof(R, outer, holes, y1, rc);
    if(houston&&name==='609 Main'){
      // Tilt the real footprint's cap and the matching facade endpoints together.
      const grade=17*hs/(maxZ-minZ);
      for(const mesh of [B,R]){
        for(let i=mesh===B?startWall:startRoof;i<mesh.v;i++){
          const j=i*3;
          if(mesh.p[j+1]!==y1)continue;
          const drop=(mesh.p[j+2]-minZ)*grade;
          mesh.p[j+1]-=drop;
          if(mesh===B){mesh.u[i*2+1]-=drop/(8*floorW);mesh.trim[i*4+1]-=drop/trim.interval}
          else {mesh.n[j+1]=1/Math.hypot(1,grade);mesh.n[j+2]=grade*mesh.n[j+1]}
        }
      }
    }
    if(hM>=32&&!complex&&!tc){
      // Keep the actual rooftop equipment above the roof.
      const inset=t=>outer.map(v=>new THREE.Vector2(cx+(v.x-cx)*t,cz+(v.y-cz)*t));
      if(!holes.length&&outer.length===4&&Math.min(maxX-minX,maxZ-minZ)>13*hs&&!williams){
        const cap=inset(.32+rv*.21),cy=y1+hs*Math.min(4,hM*.04);
        walls(R,cap,outSign,y1,cy,[.14,.16,.18],0);
        roof(R,cap,[],cy,[.22,.23,.24]);
      }
    }
    built++;
    centroids.push(footprintCenter);
    const pk = { minX, maxX, minZ, maxZ, y0, y1, hM, name: name || '', cx, cz, info: null };
    if (name) { const L = lmByName.get(norm(name)); if (L) pk.info = { n: L.n, d: L.d }; }
    for (const L of geoLm) {
      if (Math.hypot(cx - L.x, cz - L.z) > 28) continue;
      const cur = lmBest.get(L);
      if (!cur || pk.hM > cur.hM) lmBest.set(L, pk);
    }
    if (hM >= 9 || name) picks.push(pk);
    for (let gx = Math.floor(minX / OCC); gx <= Math.floor(maxX / OCC); gx++) for (let gz = Math.floor(minZ / OCC); gz <= Math.floor(maxZ / OCC); gz++) {
      const kk = gx + ',' + gz; let a = occ.get(kk); if (!a) occ.set(kk, (a = [])); a.push(pk);
    }
  }
  for (const [L, pk] of lmBest) if (!pk.info) pk.info = { n: L.n, d: L.d };

  const group = new THREE.Group();
  group.name = 'osm-city';
  const chunks = [];
  for (const B of buckets.values()) {
    if (!B.v) continue;
    const g = new THREE.BufferGeometry();
    if(B.cls==='glass')g.setAttribute('towerTrim',new THREE.Float32BufferAttribute(B.trim,4));
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
    g.setIndex(B.v > 65535 ? new THREE.Uint32BufferAttribute(B.i, 1) : new THREE.Uint16BufferAttribute(B.i, 1));
    g.computeBoundingSphere();
    /* keep CPU copies: if the GPU context is lost/restored (common on busy Windows GPUs) buffers must re-upload, or the buildings vanish */
    const m = new THREE.Mesh(g, mats[B.cls]);
    m.matrixAutoUpdate = false;
    m.castShadow = B.cls === 'glass' || B.cls === 'stone' || B.cls==='granite';
    m.receiveShadow = true;
    m.userData.cls = B.cls;
    group.add(m);
    chunks.push(m);
  }
  if(entry){
    // 88-foot portal on the park side. One extruded arch, no coplanar decals.
    const arch=new THREE.Shape();
    arch.moveTo(-11,0);arch.lineTo(-11,15.8);
    arch.absarc(0,15.8,11,Math.PI,0,true);arch.lineTo(11,0);
    arch.lineTo(8.4,0);arch.lineTo(8.4,15.8);
    arch.absarc(0,15.8,8.4,0,Math.PI,false);arch.lineTo(-8.4,0);arch.closePath();
    const gate=new THREE.Mesh(new THREE.ExtrudeGeometry(arch,{depth:2,bevelEnabled:false,curveSegments:14}),new THREE.MeshLambertMaterial({color:0xbfafa1}));
    gate.position.set(entry.cx,.08,entry.z-.25*hs);gate.scale.setScalar(hs);
    gate.name='Williams granite portal';group.add(gate);
  }
  if(crown){
    const lamp=new THREE.Mesh(new THREE.CylinderGeometry(1.2*hs,1.45*hs,1.5*hs,12),new THREE.MeshBasicMaterial({color:0xffedce}));
    lamp.position.set(crown.cx,crown.y+.75*hs,crown.cz);lamp.name='Williams beacon';
    lamp.visible=false;group.add(lamp);
    const lens=new THREE.Mesh(new THREE.BoxGeometry(1.4*hs,.8*hs,.54*hs),new THREE.MeshBasicMaterial({color:0xfff7dd}));
    lens.position.z=1.28*hs;lamp.add(lens);
    group.userData.beacon=lamp;
  }
  o.parent.add(group);

  const LOD = { granite:Infinity, garage:11000, glass: Infinity, stone: 11000, low: 5200, roof: 11000 };
  let lastX,lastY,lastZ;
  function update(camera) {
    const px = camera.position.x, pz = camera.position.z, py = Math.max(0, camera.position.y);
    // Avoid a citywide chunk scan on small camera movements.
    if(Math.abs(px-lastX)<5&&Math.abs(py-lastY)<5&&Math.abs(pz-lastZ)<5)return;
    lastX=px;lastY=py;lastZ=pz;
    const altitude=py*py*.36;
    for (const m of chunks) {
      const s=m.geometry.boundingSphere,dx=s.center.x-px,dz=s.center.z-pz;
      const range=LOD[m.userData.cls]+s.radius;
      m.visible=dx*dx+dz*dz+altitude<range*range;
    }
  }
  const _rayLocal = new THREE.Ray();
  /** Nearest building hit by a world-space ray (cheap AABB test, no triangle raycast). */
  function pick(ray) {
    _rayLocal.copy(ray);
    let best = null, bestD = Infinity;
    for (const p of picks) {
      _box.min.set(p.minX, p.y0, p.minZ); _box.max.set(p.maxX, p.y1, p.maxZ);
      if (!_rayLocal.intersectBox(_box, _hit)) continue;
      const d = _hit.distanceToSquared(ray.origin);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best ? { b: best, distance: Math.sqrt(bestD) } : null;
  }
  /** true if (x,z) lies within `pad` world units of any building footprint */
  function occupied(x, z, pad = 0) {
    for (let gx = Math.floor((x - pad) / OCC); gx <= Math.floor((x + pad) / OCC); gx++) for (let gz = Math.floor((z - pad) / OCC); gz <= Math.floor((z + pad) / OCC); gz++) {
      const a = occ.get(gx + ',' + gz); if (!a) continue;
      for (const b of a) if (x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) return true;
    }
    return false;
  }
  /** roof height (world y) of the tallest building within `pad` of (x,z), or 0 */
  function topAt(x, z, pad = 0) {
    let top = 0;
    for (let gx = Math.floor((x - pad) / OCC); gx <= Math.floor((x + pad) / OCC); gx++) for (let gz = Math.floor((z - pad) / OCC); gz <= Math.floor((z + pad) / OCC); gz++) {
      const a = occ.get(gx + ',' + gz); if (!a) continue;
      for (const b of a) if (b.y1 > top && x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) top = b.y1;
    }
    return top;
  }
  const facadeMats = [mats.glass, mats.stone, mats.low];if(mats.granite)facadeMats.push(mats.granite);
  return { picks, centroids, group, count: built, rejected: rej, chunks, update, pick, occupied, topAt, facadeMats, roofMat: mats.roof, attribution: pack.attribution };
}
