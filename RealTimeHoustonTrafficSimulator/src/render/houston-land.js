import {pineClusters} from './pine.js';
import {boulevardRow,medianRows} from './road-details.js';
import {liveOak} from './live-oak.js';
import {clearBay} from './parking.js';
import {surfaceBays,parkedCars} from './parking.js';
import {communityPark} from './community-park.js';
import {neighbourhoods} from './blocks.js';
/**
 * Houston land cover from OpenStreetMap at true scale (public/data/houston/tiles/land).
 * Polygons (residential, commercial, industrial, parking, parks, woods, scrub, water,
 * wetland, golf, cemetery, farm) are triangulated into one merged mesh per 4 km tile.
 * Detail is instanced per tile: trees in woods/parks/yards, bushes in scrub, and houses
 * lined up along the real residential streets (from the local road tiles), facing the street.
 * Input metres; `k` maps metres → world units (1 in Houston metre mode).
 */
import * as THREE from 'three';

const LAND = {
  residential: { c: 0x879d68, y: 0.05 }, commercial: { c: 0xa9a59c, y: 0.05 }, industrial: { c: 0x9d988c, y: 0.05 },
  farm: { c: 0xa3ae72, y: 0.04 }, cemetery: { c: 0x7f9a62, y: 0.06 }, grass: { c: 0x73894f, y: 0.07 },
  pitch: { c: 0x638a45, y: 0.08 }, golf: { c: 0x628f47, y: 0.07 }, park: { c: 0x507744, y: 0.08 },
  scrub: { c: 0x76804e, y: 0.07 }, wood: { c: 0x314f35, y: 0.09 }, wetland: { c: 0x4d705b, y: 0.08 },
  parking: { c: 0x8a8b8c, y: 0.11 }, water: { c: 0x3e5d58, y: 0.12 },
};
const ORDER = ['farm', 'residential', 'commercial', 'industrial', 'cemetery', 'grass', 'golf', 'pitch', 'park', 'scrub', 'wetland', 'wood', 'parking', 'water'];
const TREE_DENS = { wood: 1 / 90, park: 1 / 700, golf: 1 / 900, cemetery: 1 / 500, wetland: 1 / 400, residential: 0, scrub: 1 / 260 };
/* land uses where no house may stand (most Houston suburbs have no landuse=residential polygon) */
const NO_HOUSE = { commercial: 1, industrial: 1, parking: 1, park: 1, wood: 1, water: 1, wetland: 1, golf: 1, cemetery: 1, pitch: 1 };
const HOUSE_COLS = [0xcfc4ad, 0xbfae90, 0xd8d0c0, 0xa9aeb0, 0xb48c70, 0xc9bfa6, 0xe0d8c8, 0x9c8f80];
const ROOF_COLS = [0x55504a, 0x6a5848, 0x4c5056, 0x6f655a, 0x3f4245];
/* Houston canopy: dark glossy live oak, loblolly pine, yaupon/wax myrtle, crepe myrtle (lighter), water oak */
const TREE_COLS = [0x476f45, 0x638349, 0x396347, 0x597c45, 0x72914f, 0x4c7544];
const PINE_COLS = [0x3d5830, 0x456138, 0x37502c, 0x4b673c];

/* airfields (houston-airports.js) stay clear of trees and houses */
const inField = (x, z) => !!(globalThis.HTS_AIRPORTS2 && globalThis.HTS_AIRPORTS2.inAerodrome(x, z));
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

function ringArea(f) { let a = 0; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) a += (f[j] - f[i]) * (f[j + 1] + f[i + 1]); return a / 2; }
function inRing(f, x, z) {
  let c = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function bbox(f) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); } return [x0, z0, x1, z1]; }

/** Uniform-grid lookup of residential polygons for house placement. */
class PolyGrid {
  constructor(cell) { this.cell = cell; this.m = new Map(); }
  add(poly) {
    const [x0, z0, x1, z1] = bbox(poly[0]), c = this.cell;
    for (let gx = Math.floor(x0 / c); gx <= Math.floor(x1 / c); gx++) for (let gz = Math.floor(z0 / c); gz <= Math.floor(z1 / c); gz++) {
      const kk = gx + ',' + gz; let a = this.m.get(kk); if (!a) this.m.set(kk, (a = [])); a.push(poly);
    }
  }
  hit(x, z) {
    const a = this.m.get(Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell)); if (!a) return false;
    for (const p of a) if (inRing(p[0], x, z)) { let hole = false; for (let h = 1; h < p.length; h++) if (inRing(p[h], x, z)) { hole = true; break; } if (!hole) return true; }
    return false;
  }
}

/* ---- realistic house skins (no extra geometry): one window bay ≈ 4.2 m × 3 m floor, repeated per house size in the shader ---- */
function tileTex(draw) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); draw(x);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const WIN = [23, 13, 18, 27]; /* x, y, w, h of the window in the 64 px bay (≈1.2 m × 1.3 m) */
function houseWallMaterial() {
  const map = tileTex((x) => {
    /* light lap siding (tinted per house by the instance colour) */
    x.fillStyle = '#f3f0ea'; x.fillRect(0, 0, 64, 64);
    for (let y = 2; y < 64; y += 5) { x.fillStyle = 'rgba(70,60,50,0.10)'; x.fillRect(0, y, 64, 1); x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, y + 1, 64, 1); }
    x.fillStyle = 'rgba(60,50,40,0.18)'; x.fillRect(0, 60, 64, 4); /* foundation shadow line */
    const [wx, wy, ww, wh] = WIN;
    x.fillStyle = '#fbfbf8'; x.fillRect(wx - 2, wy - 2, ww + 4, wh + 4); /* trim */
    const g = x.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, '#6f8597'); g.addColorStop(0.45, '#3a4856'); g.addColorStop(1, '#2a333c');
    x.fillStyle = g; x.fillRect(wx, wy, ww, wh); /* glass with sky reflection */
    x.fillStyle = '#fbfbf8'; x.fillRect(wx, wy + wh / 2 - 1, ww, 2); x.fillRect(wx + ww / 2 - 1, wy, 2, wh); /* muntins */
    x.fillStyle = '#d9d4cb'; x.fillRect(wx - 3, wy + wh + 2, ww + 6, 2); /* sill */
    x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(wx - 3, wy + wh + 4, ww + 6, 1);
  });
  const emissiveMap = tileTex((x) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64);
    const [wx, wy, ww, wh] = WIN;
    const g = x.createRadialGradient(wx + ww / 2, wy + wh * 0.6, 2, wx + ww / 2, wy + wh * 0.6, ww);
    g.addColorStop(0, '#ffe2b0'); g.addColorStop(1, '#d9964a');
    x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = '#000'; x.fillRect(wx, wy + wh / 2 - 1, ww, 2); x.fillRect(wx + ww / 2 - 1, wy, 2, wh);
  });
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, map, emissive: 0xffc27a, emissiveIntensity: 0, emissiveMap });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHSeed;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_INSTANCING
  {
    float hsX = length(instanceMatrix[0].xyz), hsY = length(instanceMatrix[1].xyz), hsZ = length(instanceMatrix[2].xyz);
    float faceW = abs(normal.x) > 0.5 ? hsZ : hsX;
    vec2 rep = vec2(max(1.0, floor(faceW / 4.2 + 0.5)), max(1.0, floor(hsY / 3.0 + 0.5)));
    #ifdef USE_MAP
      vMapUv *= rep;
    #endif
    #ifdef USE_EMISSIVEMAP
      vEmissiveMapUv *= rep;
    #endif
    vHSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
  }
#else
  vHSeed = 0.5;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHSeed;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef USE_EMISSIVEMAP
  { /* each window of each house is on or off on its own, at its own brightness */
    vec2 cell = floor(vEmissiveMapUv);
    float h = fract(sin(dot(cell + vHSeed * 37.0, vec2(27.17, 91.73))) * 43758.5453);
    totalEmissiveRadiance *= step(0.735, h) * (0.36 + 0.56 * fract(h * 7.31));
  }
#endif`);
  };
  m.customProgramCacheKey = () => 'hts-house-wall-v1';
  return m;
}
function houseRoofMaterial() {
  const map = tileTex((x) => {
    /* asphalt shingles: 8 courses per tile, staggered tabs, slight colour variation */
    let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    x.fillStyle = '#c9c6c0'; x.fillRect(0, 0, 64, 64);
    for (let row = 0; row < 8; row++) {
      const y = row * 8, off = (row % 2) * 6;
      for (let c = -1; c < 6; c++) { const v = 175 + (r() * 40 | 0); x.fillStyle = `rgb(${v},${v - 2},${v - 6})`; x.fillRect(c * 12 + off, y, 11, 7); }
      x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(0, y + 7, 64, 1);
    }
  });
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, map });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined(USE_INSTANCING) && defined(USE_MAP)
  {
    float hsX = length(instanceMatrix[0].xyz), hsY = length(instanceMatrix[1].xyz), hsZ = length(instanceMatrix[2].xyz);
    float slope = length(vec2(0.55 * hsX, 0.42 * hsY));
    vMapUv *= vec2(hsZ * 1.1 / 2.0, slope / 2.0); /* one 64 px tile ≈ 2 m of roof */
  }
#endif`);
  };
  m.customProgramCacheKey = () => 'hts-house-roof-v1';
  return m;
}

/* near-white lawn mottle (mowed stripes, clumps, dry patches); multiplied by the land-cover vertex colour so big
   residential / farm polygons read as turf instead of flat pale paint under the Texas sun */
function lawnTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
  let sd = 9137; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#d2d8c6'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) { const v = r(); x.globalAlpha = 0.12 + r() * 0.22;
    x.fillStyle = v < 0.35 ? '#b8c4a4' : v < 0.65 ? '#e4e8d8' : v < 0.85 ? '#a9b893' : '#cfc9ad';
    x.fillRect(r() * 256, r() * 256, 1 + r() * 7, 1 + r() * 7); }
  for (let i = 0; i < 26; i++) { x.globalAlpha = 0.1 + r() * 0.12; x.fillStyle = r() < 0.6 ? '#9fb088' : '#d9cfae';
    x.beginPath(); x.ellipse(r() * 256, r() * 256, 10 + r() * 26, 6 + r() * 18, r() * 6.28, 0, 6.28); x.fill(); }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

/* leaf-cluster texture (luminance only — the per-tree instance colour supplies the hue): bright sunlit clumps,
   mid foliage and dark gaps, so crowns read as masses of leaves instead of flat plastic facets */
function leafTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  let sd = 4517; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#b8b8b8'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const v = r(); x.globalAlpha = 0.35 + r() * 0.5;
    x.fillStyle = v < 0.2 ? '#6a6a6a' : v < 0.5 ? '#a4a4a4' : v < 0.85 ? '#c8c8c8' : '#f2f2f2';
    const px = r() * 128, py = r() * 128, s = 1.2 + r() * 3.2;
    x.beginPath(); x.ellipse(px, py, s, s * (0.5 + r() * 0.5), r() * 6.28, 0, 6.28); x.fill();
    if (px < 6 || px > 122 || py < 6 || py > 122) { x.beginPath(); x.ellipse((px + 64) % 128, (py + 64) % 128, s, s * 0.7, 0, 0, 6.28); x.fill(); }
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; return t;
}

/* bake a foliage geometry: positions + spherical leaf UVs + vertex colour = sky light from above × ambient occlusion
   toward the crown core × a little per-clump variation */
function foliage(parts, cx, cy, cz, y0, y1, uvRep = 1.6) {
  const P = [], UV = [], C = [], N = [];
  let sd = 77; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  let rad = 0;
  for (const g of parts) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 3) rad = Math.max(rad, Math.hypot(a[i] - cx, (a[i + 1] - cy) * 1.4, a[i + 2] - cz)); }
  for (const g of parts) {
    const a = g.attributes.position.array, tone = 0.9 + rr() * 0.16;
    /* soft "sphere" normals (half clump centre, half crown centre) instead of facet normals: the crown shades like a
       rounded mass of leaves rather than cut glass, at zero extra cost */
    let mx = 0, my = 0, mz = 0; const nv = a.length / 3;
    for (let i = 0; i < a.length; i += 3) { mx += a[i]; my += a[i + 1]; mz += a[i + 2]; }
    mx /= nv; my /= nv; mz /= nv;
    for (let i = 0; i < a.length; i += 3) {
      { const ax = a[i] - mx, ay = a[i + 1] - my, az = a[i + 2] - mz, al = Math.hypot(ax, ay, az) || 1;
        const bx = a[i] - cx, by = (a[i + 1] - cy) * 0.8, bz = a[i + 2] - cz, bl = Math.hypot(bx, by, bz) || 1;
        let nx = ax / al + bx / bl, ny = ay / al + by / bl + 0.25, nz = az / al + bz / bl; const nl = Math.hypot(nx, ny, nz) || 1;
        N.push(nx / nl, ny / nl, nz / nl); }
      const x = a[i], y = a[i + 1], z = a[i + 2];
      P.push(x, y, z);
      // Continuous oblique projection avoids a stretched longitude seam.
      UV.push((x-cx+.41*(y-cy))*uvRep/rad,(z-cz-.68*(y-cy))*uvRep/rad);
      const up = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
      const out = Math.min(1, Math.hypot(x - cx, (y - cy) * 1.4, z - cz) / rad);
      const k = (0.51 + 0.57 * up) * (0.7 + 0.34 * out) * tone;
      C.push(k, k, k * 0.97);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return geo;
}
const jitter = (g, amt, seed) => {
  let sd = seed; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647) - 0.5;
  const a = g.attributes.position.array, seen = new Map();
  for (let i = 0; i < a.length; i += 3) {
    const key = a[i].toFixed(3) + ',' + a[i + 1].toFixed(3) + ',' + a[i + 2].toFixed(3);
    let d = seen.get(key); if (!d) seen.set(key, (d = [rr() * amt, rr() * amt * 0.7, rr() * amt]));
    a[i] += d[0]; a[i + 1] += d[1]; a[i + 2] += d[2];
  }
  return g;
};

function makeTreeGeos() {
  const pine=foliage(pineClusters(),0,2.9,0,1.45,4.2,1.2);
  pine.setAttribute('aEver', new THREE.Float32BufferAttribute(new Float32Array(pine.attributes.position.count).fill(1), 1));
  const trunk = new THREE.CylinderGeometry(0.09, 0.13, 1, 5, 1, true); /* no caps: top is inside the crown, base on the ground */ trunk.translate(0, 0.5, 0);
  const body = new THREE.BoxGeometry(1, 1, 1); body.translate(0, 0.5, 0);
  /* top/bottom faces map to the dark corner of the window texture (no "windows" on roofs) */
  { const uv = body.attributes.uv; for (let i = 8; i < 16; i++) uv.setXY(i, 0.02, 0.02); uv.needsUpdate = true; }
  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.55, 0, -0.55, 0.55, 0, -0.55, 0, 0.42, -0.55, -0.55, 0, 0.55, 0, 0.42, 0.55, 0.55, 0, 0.55,
    -0.55, 0, -0.55, 0, 0.42, -0.55, 0, 0.42, 0.55, -0.55, 0, -0.55, 0, 0.42, 0.55, -0.55, 0, 0.55,
    0.55, 0, -0.55, 0.55, 0, 0.55, 0, 0.42, 0.55, 0.55, 0, -0.55, 0, 0.42, 0.55, 0, 0.42, -0.55], 3));
  roof.computeVertexNormals();
  { /* shingle UVs: u along the ridge, v from eave (0) to ridge (1); gable ends sample the plain bottom row */
    const pa = roof.attributes.position, uv = new Float32Array(pa.count * 2);
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), gable = i < 6;
      uv[2 * i] = gable ? 0.5 : (z + 0.55) / 1.1; uv[2 * i + 1] = gable ? 0.01 : y / 0.42;
      void x;
    }
    roof.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const shadeY = (g, y0, y1) => { const a = g.attributes.position.array, col = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) { const kk = 0.55 + 0.45 * Math.min(1, Math.max(0, (a[i + 1] - y0) / (y1 - y0))); col[i] = col[i + 1] = col[i + 2] = kk; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
  void shadeY;
  // Three interlocking, asymmetric boughs cost 60 triangles versus 80 for the sphere.
  const boughs=[[-.54,1.53,.04,1.08,.73,1.05],[.52,1.49,-.24,1.02,.69,1.04],[.15,1.91,.33,.94,.73,.96]];
  const crownLo=foliage(boughs.map(([x,y,z,w,h,d],i)=>{
    const g=new THREE.IcosahedronGeometry(1,0);
    g.scale(w,h,d);g.rotateY(i*2.4);g.translate(x,y,z);
    return jitter(g,.16,5+i);
  }),0,1.6,0,.68,2.7,1.35);
  crownLo.setAttribute('aEver',new THREE.Float32BufferAttribute(new Float32Array(crownLo.attributes.position.count).fill(1),1));
  const pineLo=foliage(pineClusters(true),0,2.9,0,1.45,4.2,.9);
  pineLo.setAttribute('aEver', new THREE.Float32BufferAttribute(new Float32Array(pineLo.attributes.position.count).fill(1), 1));
  return { crownLo, pine, pineLo, trunk, body, roof };
}

export function createHoustonLand({ parent, eco=false, k = 1, base = '/data/houston/', offset = 60, slice = 16, radius = 12000, detailRadius = 5200, onHouse = null }) {
  const root = new THREE.Group(); root.name = 'houston-land'; parent.add(root);
  const X = (x) => (x - offset) * k + offset;
  const geos = makeTreeGeos(), oak=liveOak();
  // Align painted bays with each parking polygon's longest boundary.
  const parkingCanvas=document.createElement('canvas');
  parkingCanvas.width=parkingCanvas.height=512;
  const pc=parkingCanvas.getContext('2d');
  pc.fillStyle='#605f5d';pc.fillRect(0,0,512,512);
  const grain=rng(23);
  for(let i=0;i<14000;i++){
    pc.fillStyle=grain()<.5?'#646361':'#595958';
    pc.fillRect(grain()*512,grain()*512,grain()*4,grain()*4);
  }
  pc.fillStyle='#c3bda6';
  for(let i=0;i<6;i++){
    pc.fillRect(i*512/6,0,3,158);pc.fillRect(i*512/6,354,3,158);
  }
  pc.fillRect(0,0,512,3);
  const parkingMap=new THREE.CanvasTexture(parkingCanvas);
  parkingMap.wrapS=parkingMap.wrapT=THREE.RepeatWrapping;
  parkingMap.anisotropy=4;parkingMap.colorSpace=THREE.SRGBColorSpace;
  const mats = {
    parking:new THREE.MeshLambertMaterial({map:parkingMap}),
    land: new THREE.MeshLambertMaterial({ vertexColors: true, map: lawnTexture(), depthWrite: false, polygonOffset:true, polygonOffsetFactor:-.65, polygonOffsetUnits:-2 }),
    water: new THREE.MeshPhongMaterial({ color: 0x395f64, specular:0x081212, shininess:5, polygonOffset: true, polygonOffsetFactor: -.45, polygonOffsetUnits: -1 }),
    oak: oak.mat.clone(),
    crown: new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: leafTexture() }),
    trunk: new THREE.MeshLambertMaterial({ color: 0x5a4632 }),
    body: houseWallMaterial(),
    /* driveways, fences, pools: same box geometry but no wall texture */
    flat: new THREE.MeshLambertMaterial({ color: 0xffffff }),
    roof: houseRoofMaterial(),
    rail: new THREE.MeshLambertMaterial({ color: 0x5d564e }),
  };
  const stats = { tiles: 0, tris: 0, trees: 0, houses: 0 };
  const tiles = new Map();
  let index = null, busy = false, majorBy = null;
  /* major roads (freeways, frontage roads, arterials) bucketed by land tile, so houses never sit on them */
  const majorRoads = () => majorBy || (majorBy = fetch(base + 'roads-major.json').then((r) => r.json()).then((d) => {
    const T = index.tile, m = new Map(), M = 40;
    for (const r of d.roads || []) {
      const p = r.p; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
      for (let tx = Math.floor((x0 - M) / T); tx <= Math.floor((x1 + M) / T); tx++) for (let tz = Math.floor((z0 - M) / T); tz <= Math.floor((z1 + M) / T); tz++) {
        const kk = tx + '_' + tz; let l = m.get(kk); if (!l) m.set(kk, (l = [])); l.push(r);
      }
    }
    return m;
  }).catch(() => new Map()));
  const ready = fetch(base + 'tiles/index.json').then((r) => r.json()).then((d) => { index = d; index.land = new Set(d.layers.land); index.local = new Set(d.layers.local || []); index.minor = new Set(d.layers.minor || []); return d; });

  /**
   * Drop sprawling OSM “water” that floods neighborhoods (e.g. Magnolia Park /
   * East End tagged as riverbank / ship-channel). Real ponds & compact lakes stay;
   * the Ship Channel / Brays still draw from waterways ribbons.
   *
   * Magnolia Park (East End) is dry residential south of the Turning Basin —
   * only the channel north edge and Brays on the east should read as water.
   */
  function inMagnoliaParkBand(x0, z0, x1, z1) {
    /* ~29.725–29.752 N, 95.31–95.27 W in world metres */
    return !(x1 < 6000 || x0 > 9800 || z1 < 1100 || z0 > 4200);
  }
  function isSpuriousWater(outer) {
    if (!outer || outer.length < 6) return true;
    const A = Math.abs(ringArea(outer));
    const [x0, z0, x1, z1] = bbox(outer);
    const bw = x1 - x0, bh = z1 - z0;
    const boxA = Math.max(1, bw * bh);
    const fill = A / boxA;
    const eastEnd = inMagnoliaParkBand(x0, z0, x1, z1);
    /* East End / Magnolia Park is dry residential — drop neighborhood-scale water fills */
    if (eastEnd) {
      if (A > 80000) return true;
      if ((bw > 900 || bh > 900) && fill < 0.62) return true;
      if (A > 400000 && (bw > 2500 || bh > 2500)) return true;
    }
    if (A < 200000) return false; /* small ponds / turning basins OK */
    if (A > 5e6 && fill > 0.4) return false; /* keep real bay / lake chunks */
    /* sprawling ship-channel mis-tags: huge bbox, low fill fraction */
    if ((bw > 1800 || bh > 1800) && fill < 0.45) return true;
    if (A > 600000 && fill < 0.38) return true;
    return false;
  }

  function polyTris(poly, y, col, P, C, I) {
    const outer = poly[0];
    if (outer.length < 6) return;
    const v2 = (f) => { const a = []; for (let i = 0; i < f.length; i += 2) a.push(new THREE.Vector2(f[i], f[i + 1])); if (a.length > 2 && a[0].equals(a[a.length - 1])) a.pop(); return a; };
    let contour = v2(outer); if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    const holes = poly.slice(1).map(v2).map((h) => (THREE.ShapeUtils.isClockWise(h) ? h : h.reverse()));
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, holes); } catch { return; }
    const all = contour.concat(...holes), b = P.length / 3;
    for (const p of all) { P.push(X(p.x), y, X(p.y)); C.push(col.r, col.g, col.b); }
    for (const t of tris) I.push(b + t[0], b + t[2], b + t[1]);
  }

  function ribbon(pts, w, y, P, I) {
    const n = pts.length / 2; if (n < 2) return;
    const b = P.length / 3;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      let tx = pts[2 * i1] - pts[2 * i0], tz = pts[2 * i1 + 1] - pts[2 * i0 + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const nx = -tz * w / 2, nz = tx * w / 2;
      P.push(X(pts[2 * i] + nx), y, X(pts[2 * i + 1] + nz), X(pts[2 * i] - nx), y, X(pts[2 * i + 1] - nz));
      if (i) { const a = b + 2 * (i - 1); I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }

  function mesh(P, I, mat, C) {
    if (!I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    if (C && mat.map) { const uv = new Float32Array(P.length / 3 * 2); for (let i = 0, j = 0; i < P.length; i += 3, j += 2) { uv[j] = P[i] / 22; uv[j + 1] = P[i + 2] / 22; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
    const nrm = new Float32Array(P.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    // Paint land classes in index order after terrain, before parking and roads.
    if(mat===mats.land)m.renderOrder=-2;
    stats.tris += I.length / 3;
    return m;
  }

  function instanced(geo, mat, list, shadow) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    list.forEach((o, i) => {
      q.setFromAxisAngle(up, o.r || 0); t.set(X(o.x), o.y || 0, X(o.z)); s.set(o.sx * k, o.sy * k, o.sz * k);
      m4.compose(t, q, s); im.setMatrixAt(i, m4);
      if (o.c != null) im.setColorAt(i, c.setHex(o.c));
    });
    im.castShadow = !!shadow; im.receiveShadow = true; im.computeBoundingSphere();
    return im;
  }

  const yieldIf = async (st) => { if (performance.now() - st.t > slice) { await new Promise((r) => setTimeout(r, 0)); st.t = performance.now(); } };
  const MAX_TREES = 4200, MAX_HOUSES = 14000;
  const TREE_SCALE = 1;
  /* Houston lot frontage: ~9-11.5 m inside the Loop (Heights / Montrose 33-50 ft lots, townhome rows), 10-12.5 m in the
   master-planned suburbs (40-50 ft lots: Bridgeland, Cinco Ranch, Sienna, First Colony, Kingwood, The Woodlands) */
const LOOP_R = 9800; /* ~I-610 from downtown */
const LOD_NEAR = 2200; /* beyond this (camera distance) a detail tile drops to its cheap aerial form */

  /** Base layer: land-use polygons, water, bayous, rail. Cheap; kept for the whole 12 km ring. */
  async function buildTile(key) {
    const d = await fetch(base + 'tiles/land/' + key + '.json').then((r) => r.json()).catch(() => null);
    if (!d) return null;
    const g = new THREE.Group();
    const parkP=[],parkI=[],parkUV=[],lots=[];
    const P = [], C = [], I = [], WP = [], WI = [], RP = [], RI = [];
    const col = new THREE.Color(), st = { t: performance.now() };
    const resid = new PolyGrid(250), block = new PolyGrid(250), water = new PolyGrid(250), treeAreas = [];
    for (const cls of ORDER) {
      const multis = d.classes[cls]; if (!multis) continue;
      const spec = LAND[cls];
      /* each entry is one OSM area: a list of polygons, each [outerRing, ...holeRings] */
      for (const poly of multis.flat(1)) {
        if(cls==='parking'){
          const f=poly[0],first=parkP.length;
          let mx=0,angle=0;
          for(let i=2;i<f.length;i+=2){
            const dx=f[i]-f[i-2],dz=f[i+1]-f[i-1],len=dx*dx+dz*dz;
            if(len>mx){mx=len;angle=Math.atan2(dz,dx)}
          }
          lots.push({poly,angle,bounds:bbox(f)});
          polyTris(poly,.136*k,col,parkP,[],parkI);
          const c=Math.cos(angle),s=Math.sin(angle);
          for(let i=first;i<parkP.length;i+=3){
            const x=parkP[i]-f[0],z=parkP[i+2]-f[1];
            parkUV.push((x*c+z*s)/16.8,(z*c-x*s)/17.4);
          }
        }else if (cls === 'water') {
          if (isSpuriousWater(poly[0])) continue; /* Magnolia Park / East End flood fix */
          polyTris(poly, spec.y * k, col.setHex(spec.c), WP, [], WI); water.add(poly);
        } else {
          col.setHex(spec.c).offsetHSL(0, 0, (hash(poly[0].length * 977 + (poly[0][0] | 0)) - 0.5) * 0.06);
          polyTris(poly, spec.y * k, col, P, C, I);
        }
        if (cls === 'residential') resid.add(poly);
        else if (NO_HOUSE[cls]) block.add(poly);
        if (TREE_DENS[cls]) treeAreas.push([cls, poly]);
        await yieldIf(st);
      }
    }
    /* Cap waterway ribbon width — OSM sometimes marks canal width as neighborhood-wide.
       East End / Magnolia Park: keep Brays & Ship Channel as thin channels, not swamp fill. */
    for (const wl of d.waterways || []) {
      let w = Math.min(wl.w || 8, 48);
      const p = wl.p;
      if (p && p.length >= 4) {
        let inEast = false;
        for (let i = 0; i < p.length; i += 2) {
          if (p[i] > 6000 && p[i] < 9800 && p[i + 1] > 1100 && p[i + 1] < 4200) { inEast = true; break; }
        }
        if (inEast) w = Math.min(w, 28);
      }
      if(!p||p.length<4)continue;
      // Grassy easements follow channel widths. Paint before roads and water.
      if(w>=5){
        const start=P.length;
        ribbon(p,w+Math.min(16,w*.72),.096*k,P,I);
        for(let j=start;j<P.length;j+=3){
          const edge=hash((P[j]*.06|0)+127*(P[j+2]*.06|0));
          C.push(.095+edge*.035,.183+edge*.057,.069+edge*.021);
        }
      }
      // Index the rendered channel as well as polygonal lakes.
      for(let j=2;j<p.length;j+=2){
        const x=p[j-2],z=p[j-1],a=p[j],b=p[j+1],l=Math.hypot(a-x,b-z);
        if(l<.01)continue;
        const dx=(z-b)*(w/2+1)/l,dz=(a-x)*(w/2+1)/l;
        water.add([[x+dx,z+dz,a+dx,b+dz,a-dx,b-dz,x-dx,z-dz]]);
      }
      ribbon(p, w, LAND.water.y * k + 0.01 * k, WP, WI);
    }
    for (const rl of d.rail || []) ribbon(rl.p, 3.4, 0.13 * k, RP, RI);
    const lot=mesh(parkP,parkI,mats.parking);
    if(lot){lot.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(parkUV,2));g.add(lot)}
    for (const m of [mesh(P, I, mats.land, C), mesh(WP, WI, mats.water), mesh(RP, RI, mats.rail)]) if (m) g.add(m);
    return { g, resid, block, water, treeAreas, lots };
  }

  /** Detail layer (trees, bushes, houses): built lazily only for tiles near the camera. */
  /* small LRU of local street tiles (shared by neighbouring tiles' house checks) */
  const _lt = new Map();
  function localTile(k) {
    let pr = _lt.get(k);
    if (!pr) { pr = fetch(base + 'tiles/local/' + k + '.json').then((r) => r.json()).catch(() => null); _lt.set(k, pr); if (_lt.size > 48) _lt.delete(_lt.keys().next().value); }
    return pr;
  }
  const blocks=neighbourhoods({root,geos,mats,instanced,base,eco,localTile});
  const footDone = new Set(); /* register lot footprints once per tile, not on every LOD rebuild */
  async function buildDetail(key, t, lite = false) {
    let onRoad=()=>false;
    const seed = key.split('_').reduce((a, v) => a * 131 + (+v + 997), 7), rnd = rng(seed), st = { t: performance.now() };
    const trees = [], bushes = [], houses = [], roofs = [], flats = [], garages = [], drives=[];
    for (const [cls, poly] of t.treeAreas) {
      const area = Math.abs(ringArea(poly[0])), n = Math.min(cls === 'wood' ? 700 : 270, Math.floor(area * TREE_DENS[cls] * TREE_SCALE * (cls==='park'&&Math.hypot(...key.split('_').map(Number))*index.tile<12000?1.65:1)));
      const [x0, z0, x1, z1] = bbox(poly[0]);
      for (let i = 0, tries = 0; i < n && tries < n * 3 && trees.length + bushes.length < MAX_TREES; tries++) {
        const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
        if (!inRing(poly[0], x, z) || inField(x, z) || (t.water && t.water.hit(x, z))) continue; i++;
        const h = cls === 'scrub' ? 1 + rnd() * 1.6 : 7 + rnd() * 9;
        (cls === 'scrub' ? bushes : trees).push({ x, z, sx: h * 0.42, sy: h * 0.5, sz: h * 0.42, r: rnd() * 6.28, c: TREE_COLS[(rnd() * TREE_COLS.length) | 0] });
      }
      await yieldIf(st);
    }
    if (!index.local.has(key) && (trees.length || bushes.length)) {
      /* downtown / midtown streets live in the minor tiles: keep park and street-tree crowns off them too */
      const mr0 = index.minor && index.minor.has(key) ? await fetch(base + 'tiles/minor/' + key + '.json').then((r) => r.json()).catch(() => null) : null;
      const maj = ((await majorRoads()).get(key) || []).concat((mr0 && mr0.roads) || []), occ = new Set(), cell = 4, ck = (gx, gz) => gx * 1000003 + gz;
      for (const r of maj) { const p = r.p, R = Math.ceil((r.w / 2 + 3) / cell);
        for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2], az = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[i] - ax, p[i + 1] - az) / cell));
          for (let j = 0; j <= n; j++) { const gx = Math.floor((ax + (p[i] - ax) * j / n) / cell), gz = Math.floor((az + (p[i + 1] - az) * j / n) / cell);
            for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) occ.add(ck(gx + dx, gz + dz)); } } }
      for (const arr of [trees, bushes]) { let k = 0; for (const o of arr) if (!occ.has(ck(Math.floor(o.x / cell), Math.floor(o.z / cell)))) arr[k++] = o; arr.length = k; }
    }
    /* houses: both sides of real residential streets, inside residential land use, facing the street */
    if (index.local.has(key) && !blocks.available(key)) {
      const lr = await localTile(key);
      /* streets of the 8 neighbouring tiles too, so houses near a tile edge don't land on a street from the next tile */
      const [kx, kz] = key.split('_').map(Number), nbr = [];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const nk = (kx + dx) + '_' + (kz + dz); if ((dx || dz) && index.local.has(nk)) nbr.push(localTile(nk)); }
      const nbRoads = (await Promise.all(nbr)).flatMap((d) => (d && d.roads) || []);
      const mr = index.minor && index.minor.has(key) ? await fetch(base + 'tiles/minor/' + key + '.json').then((r) => r.json()).catch(() => null) : null;
      /* 4 m occupancy grid of every carriageway so houses never sit on a street */
      const occ = new Set(), cell = 4, ck = (gx, gz) => gx * 1000003 + gz;
      const maj = (await majorRoads()).get(key) || [];
      for (const r of ((lr && lr.roads) || []).concat((mr && mr.roads) || [], maj, nbRoads)) {
        /* cells whose centre lies within half-width + 3 m of the centreline (a round brush, not a square one, so lots
           can sit at a real 15-18 m setback without the corners of the brush rejecting them) */
        const p = r.p, rad = r.w / 2 + 3, R = Math.ceil(rad / cell) + 1, rr = (rad + cell * 0.35) ** 2;
        for (let i = 2; i < p.length; i += 2) {
          const ax = p[i - 2], az = p[i - 1], L = Math.hypot(p[i] - ax, p[i + 1] - az), n = Math.max(1, Math.ceil(L / cell));
          for (let j = 0; j <= n; j++) {
            const qx = ax + (p[i] - ax) * j / n, qz = az + (p[i + 1] - az) * j / n, gx = Math.floor(qx / cell), gz = Math.floor(qz / cell);
            for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
              const ex = (gx + dx + 0.5) * cell - qx, ez = (gz + dz + 0.5) * cell - qz;
              if (ex * ex + ez * ez <= rr) occ.add(ck(gx + dx, gz + dz));
            }
          }
        }
        await yieldIf(st);
      }
      /* park / wood polygons often span the streets through them (downtown): keep their trees off the pavement */
      for (const arr of [trees, bushes]) { let k = 0; for (const o of arr) if (!occ.has(ck(Math.floor(o.x / cell), Math.floor(o.z / cell)))) arr[k++] = o; arr.length = k; }
      onRoad=(x,z)=>occ.has(ck(Math.floor(x/cell),Math.floor(z/cell)));
      // Reuse the existing road mask and instanced tree batches for suburban rows.
      const planted=new Set(),cap=lite?90:220;
      const plant=(x,z,ux,uz)=>{
        if(planted.size>=cap||trees.length>=MAX_TREES)return false;
        if(Math.floor(x/index.tile)!==kx||Math.floor(z/index.tile)!==kz||onRoad(x,z))return;
        const bucket=ck(Math.floor(x/9),Math.floor(z/9));
        if(planted.has(bucket)||t.water.hit(x,z)||window.HTS_OSM_CITY?.occupied?.(X(x),X(z),3))return;
        if(onRoad(x-6*ux,z-6*uz)||onRoad(x+6*ux,z+6*uz))return;
        planted.add(bucket);
        const v=hash(bucket|0),h=6.8+v*2.6;
        trees.push({x,z,sx:h*.37,sy:h*.5,sz:h*.37,r:v*6.28,c:TREE_COLS[Math.floor(v*TREE_COLS.length)]});
      };
      medianRows(maj,(x,z,ux,uz,gap)=>{
        if(gap>=13){plant(x,z,ux,uz);return}
        if(bushes.length>=350||Math.floor(x/index.tile)!==kx||Math.floor(z/index.tile)!==kz)return;
        for(const d of [-3,0,3]){
          const a=x+d*ux,b=z+d*uz;
          if(!onRoad(a,b)&&!t.water.hit(a,b)&&!window.HTS_OSM_CITY?.occupied?.(X(a),X(b),2))
            bushes.push({x:a,z:b,sx:1.12,sy:.49,sz:1.09,r:0,c:0x57733c});
        }
      });
      for(const r of maj)boulevardRow(r,plant);
      for(const r of mr?.roads||[])if(Math.abs(kx)>3||Math.abs(kz)>2)boulevardRow(r,plant);
      const clearLot = (x, z, w, d, a) => { /* whole rotated footprint (+2 m) off every carriageway, not just its centre */
        const s = Math.sin(a), c = Math.cos(a);
        for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const v of [-0.5, 0, 0.5]) { const lx = u * (w + 2), lz = v * (d + 2); if (occ.has(ck(Math.floor((x + lx * c + lz * s) / cell), Math.floor((z - lx * s + lz * c) / cell)))) return false; }
        return true; };
      const free = (x, z) => { for (const ox of [-3, 0, 3]) for (const oz of [-3, 0, 3]) if (occ.has(ck(Math.floor((x + ox) / cell), Math.floor((z + oz) / cell)))) return false; return true; };
      const regFoot = !lite && !footDone.has(key) && typeof window !== 'undefined' && !!window.registerBldgFoot;
      if (regFoot) footDone.add(key);
      const streets = ((lr && lr.roads) || []).filter((r) => r.h === 'residential' || r.h === 'living_street' || r.h === 'unclassified')
        .concat(((mr && mr.roads) || []).filter((r) => r.h === 'tertiary' && rnd() < 0.7));
      /* very dense tiles thin evenly instead of filling the first streets and leaving the rest bare */
      let sLen = 0;
      for (const r of streets) for (let i = 2; i < r.p.length; i += 2) sLen += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]);
      const keep = Math.min(1, (MAX_HOUSES * 0.95) / Math.max(1, sLen * 0.125));
      outer: for (const r of streets) {
        if(r.j)continue;
        const p = r.p, inner0 = Math.hypot(p[0] - offset, p[1] - offset) < LOOP_R;
        /* inside the Loop ~1 street in 5 has rebuilt as 3-storey townhome rows (Heights, Montrose, Midtown, EaDo, Rice Military) */
        const town = inner0 && rnd() < 0.22;
        /* the pine belt (Spring, Kingwood, The Woodlands) keeps most of its trees on the lots */
        const belt = Math.min(1, Math.max(0, (-p[1] - 14000) / 20000)), lotTree = 0.45 + 0.4 * belt;
        const setback = r.w / 2 + (r.h === 'tertiary' ? 17 : inner0 ? 15.5 : 17.5); /* ROW half + front yard + half the house */
        let acc = 4 + rnd() * 6;
        for (let i = 2; i < p.length; i += 2) {
          const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, L = Math.hypot(dx, dz);
          if (L < 1) continue;
          const ux = dx / L, uz = dz / L, ang = Math.atan2(ux, uz);
          for (let step = 12; acc < L - 5; acc += step) {
            /* frontage (dep, along the street) first, so lots pack edge to edge with only a side yard between */
            const fr = town ? 6.2 + rnd() * 1.4 : inner0 ? 9 + rnd() * 2.5 : 10 + rnd() * 2.5;
            step = fr + (town ? 0.3 : inner0 ? 1.1 : 1.6) + rnd() * 0.9;
            for (const sd of [-1, 1]) {
              const x = ax + ux * acc - uz * setback * sd, z = az + uz * acc + ux * setback * sd;
              if (rnd() > keep * 0.985 || t.block.hit(x, z) || !free(x, z) || inField(x, z) || (window.HTS_HOUSE_EXCL && window.HTS_HOUSE_EXCL(X(x), X(z)))) continue;
              const w = town ? 13 + rnd() * 3 : inner0 ? 10 + rnd() * 4 : 12 + rnd() * 5, dep = fr, h2 = rnd(), h = town ? 9.4 + h2 * 1.6 : h2 < (inner0 ? 0.45 : 0.3) ? 6.8 + rnd() * 1.4 : 3.6 + rnd() * 1.2;
              /* also test the live Houston road network (freeways/arterials/ramps streamed by the road renderer) */
              if (!clearLot(x, z, w, dep, ang) || (window.HTS_ROAD_NEAR && window.HTS_ROAD_NEAR(X(x), X(z), X(Math.max(w, dep) * 0.6) - X(0)))) continue;
              houses.push({ x, z, sx: w, sy: h, sz: dep, r: ang, c: HOUSE_COLS[(rnd() * HOUSE_COLS.length) | 0] });
              /* so tour helis / traffic can avoid landing inside residential footprints */
              if (regFoot) window.registerBldgFoot(X(x), X(z), X(w), X(dep), key);
              const rh = 3 + rnd() * 1.5, rc = ROOF_COLS[(rnd() * ROOF_COLS.length) | 0];
              roofs.push({ x,z,y:h*k,sx:w*1.06,sy:rh,sz:dep*1.06,r:ang,c:rc });
              /* front garage + driveway to the kerb, backyard fence, sometimes a pool (common in Houston) */
              const px = -uz * sd, pz = ux * sd, gs = rnd() < 0.5 ? -1 : 1, ga = gs * (dep / 2 - 3.2);
              const gFront = setback - w / 2 - 6, dLen = Math.max(1.5, gFront - r.w / 2);
              if (rnd() < 0.7 && !lite) {
                const gd = setback - w / 2 - 3;
                garages.push({ x: ax + ux * (acc + ga) + px * gd, z: az + uz * (acc + ga) + pz * gd, sx: 6, sy: 3.1, sz: 6.3, r: ang, c: houses[houses.length - 1].c });
              }
              const dd = r.w / 2 + dLen / 2;
              // Reuse the same offset and frontage as the driveway mesh.
              if(!lite&&dLen>=3.4&&acc+ga>4&&acc+ga<L-4){
                const rx=ax+ux*(acc+ga),rz=az+uz*(acc+ga),depth=gFront-2.85;
                drives.push({x:X(rx+px*depth),z:X(rz+pz*depth),rx:X(rx),rz:X(rz)});
              }
              if (!lite) flats.push({ x: ax + ux * (acc + ga) + px * dd, z: az + uz * (acc + ga) + pz * dd, y: 0.1 * k, sx: dLen + 0.4, sy: 0.08, sz: 5, r: ang, c: 0xb9b6ae });
              const back = setback + w / 2 + 10;
              if (rnd() < 0.5 && !lite) flats.push({ x: ax + ux * acc + px * back, z: az + uz * acc + pz * back, y: 0, sx: 0.12, sy: 1.8, sz: step + 0.2, r: ang, c: 0x86705a });
              if (rnd() < 0.14 && !lite) { const pd = setback + w / 2 + 4.5; flats.push({ x: ax + ux * (acc - ga * 0.4) + px * pd, z: az + uz * (acc - ga * 0.4) + pz * pd, y: 0.1 * k, sx: 4.2, sy: 0.06, sz: 8, r: ang, c: 0x3fa6cc }); }
              if (rnd() < (town ? 0.15 : lotTree) && trees.length < MAX_TREES * 1.4) { const th = 6 + rnd() * 7; trees.push({ x: x - uz * sd * (dep * 0.5 + 6) + ux * (rnd() - 0.5) * 10, z: z + ux * sd * (dep * 0.5 + 6) + uz * (rnd() - 0.5) * 10, sx: th * 0.42, sy: th * 0.5, sz: th * 0.42, r: rnd() * 6.28, c: TREE_COLS[(rnd() * TREE_COLS.length) | 0] }); }
              if (onHouse) onHouse(x, z);
              if (houses.length >= MAX_HOUSES) break outer;
            }
          }
          acc -= L;
          await yieldIf(st);
        }
      }
    }
    const detail = new THREE.Group();detail.userData.drives=drives;
    if(key==='-8_3'){const park=communityPark(k);detail.add(instanced(geos.body,mats.flat,park.boxes,false));trees.push(...park.trees);}
    /* pine belt: share of pines rises north of ~Aldine to ~75% in Spring / Kingwood / The Woodlands */
    const clearTree=({x,z})=>!onRoad(x,z)&&!t.water.hit(x,z)&&!inField(x,z)&&!window.HTS_LIGHTS2?.onPave(x,z,null);
    const oaks = [], pines = [];
    for (const o of trees) {
      if(!clearTree(o))continue;
      const pz = Math.min(1, Math.max(0, (-o.z - 14000) / 20000)) * 0.75;
      if (pz > 0 && hash((o.x * 7.1 + o.z * 3.3) | 0) < pz) { o.c = PINE_COLS[(hash((o.x | 0) ^ 0x5bd1) * PINE_COLS.length) | 0]; const v=hash((o.x*13-o.z*17)|0);
        o.sy*=.82+.19*v;o.sx*=.96+.18*v;o.sz*=1.12-.16*v;pines.push(o); }
      else {
        if(Math.hypot(o.x,o.z)<12500){
          const q=hash((o.x*53+o.z*17)|0);
          o.sx*=.83+q*.21;o.sz*=1.02-q*.18;
          o.sy*=.83+q*.25;
          if(!lite&&q<.33&&bushes.length<320&&t.treeAreas.length){
            bushes.push({...o,sx:1.6,sy:.55,sz:1.3,c:0x40562a});
          }
        }
        oaks.push(o);
      }
    }
    /* Aerial form uses simpler crowns and keeps the trunks. No bushes / garages /
       driveways / fences or shadow casting */
    // Write trunk transforms directly, without copying each tree into another object.
    const count=oaks.length+pines.length;
    const stems=count?new THREE.InstancedMesh(geos.trunk,mats.trunk,count):null;
    if(stems){
      const matrix=new THREE.Matrix4();let j=0;
      for(const row of [oaks,pines])for(const o of row){
        const evergreen=row===pines;
        const radius=o.sx*k*(evergreen ? .58 : 1);
        matrix.makeScale(radius,o.sy*k*(evergreen?2.48:1.65),radius);
        matrix.setPosition(X(o.x),o.y||0,X(o.z));
        stems.setMatrixAt(j++,matrix);
      }
      stems.receiveShadow=true;stems.computeBoundingSphere();detail.add(stems);
    }
    const parts = lite ? [
      instanced(oak.far, mats.oak, oaks, false),
      instanced(geos.pineLo, mats.crown, pines, false),
      instanced(geos.body,mats.body,houses,false),
      instanced(geos.roof, mats.roof, roofs, false),
    ] : [
      instanced(oak.geo, mats.oak, oaks, true),
      instanced(geos.crownLo, mats.crown, bushes.filter(clearTree), false), /* knee-high shrubs: 8-tri crown, no shadow */
      instanced(geos.pine, mats.crown, pines, true),
      instanced(geos.body, mats.body, houses.concat(garages), true),
      instanced(geos.roof, mats.roof, roofs, true),
      instanced(geos.body, mats.flat, flats, false),
    ];
    for (const im of parts) if (im) detail.add(im);
    detail.userData.lite = lite; detail.userData.houses = houses.length;
    stats.trees += trees.length + bushes.length; stats.houses += houses.length;
    return detail;
  }

  let px=Infinity,pz=Infinity,loaded=-1,parking=null,parkingReady=false;
  function refreshParking(mx,mz,alt){
    if(alt>1750){if(parking)parking.visible=false;return}
    if(parking)parking.visible=true;
    const ready=!!window.HTS_OSM_CITY;
    if(loaded===tiles.size&&parkingReady===ready&&Math.abs(px-mx)<90&&Math.abs(pz-mz)<90)return;
    loaded=tiles.size;px=mx;pz=mz;parkingReady=ready;
    const range=eco?460:800,limit=eco?220:640,near=[];
    for(const tile of tiles.values())for(const lot of tile.base?.lots||[]){
      const [x0,z0,x1,z1]=lot.bounds;
      const dist=Math.max(0,x0-mx,mx-x1,z0-mz,mz-z1);
      if(dist<range)near.push({lot,dist});
    }
    const cars=[];
    for(const {lot} of near.sort((a,b)=>a.dist-b.dist)){
      lot.bays??=surfaceBays(lot.poly,lot.angle,inRing,eco);
      for(const car of lot.bays){
        if(Math.abs(car.x-mx)>range||Math.abs(car.z-mz)>range)continue;
        if(window.HTS_OSM_CITY?.occupied?.(car.x,car.z,1.9)||!clearBay(car,window.HTS_LIGHTS2?.onPave))continue;
        cars.push(car);if(cars.length>=limit)break;
      }
      if(cars.length>=limit)break;
    }
    if(parking){root.remove(parking);disposeGroup(parking)}
    parking=parkedCars(cars,mx,mz,eco?150:230);if(parking)root.add(parking);
  }
  const disposeGroup = (g) => g.traverse((o) => { if (o.isInstancedMesh){ o.dispose();if(o.userData.parked)o.material.dispose(); } else if (o.geometry && !Object.values(geos).includes(o.geometry)) o.geometry.dispose(); });

  let lastCam = null;
  async function update(camX, camZ, camDist = 0) {
    if (!index || busy) return;
    busy = true;
    try {
      /* while the camera is moving, skip heavy builds so panning stays smooth; catch up once it settles */
      const moved = lastCam ? Math.hypot(camX - lastCam[0], camZ - lastCam[1]) : 0;
      lastCam = [camX, camZ];
      const moving = moved > 120 * k;
      const mx = (camX - offset) / k + offset, mz = (camZ - offset) / k + offset, T = index.tile;
      if(!moving&&Math.abs(k-1)<.01)refreshParking(mx,mz,camDist);
      const showDetail = camDist < 26000 * k; /* houses + trees stay on up to tour / aerial altitude */
      const dist = (key) => { const [ax, az] = key.split('_').map(Number); return Math.hypot((ax + 0.5) * T - mx, (az + 0.5) * T - mz); };
      /* detail: show/hide, drop far ones, build at most one nearby per tick */
      let nextDetail = null;
      /* the detail ring widens with altitude: street level keeps the old ~5 km ring (same cost as before),
         tour / aerial heights reach the full detailRadius */
      const dR = Math.min(detailRadius, 5000 + Math.max(0, camDist / k - 1200) * 0.85);
      for (const [key, t] of tiles) {
        if (!t.base) continue;
        const dd = dist(key), near = showDetail && dd < dR + T * 0.7;
        /* full detail only close to the camera; farther tiles (or any tile from altitude) use the cheap aerial form */
        const eff = Math.hypot(Math.max(0, dd - T * 0.5), camDist * 0.75);
        const wantLite = t.detail && t.detail.userData.lite ? eff > LOD_NEAR * k : eff > LOD_NEAR * 1.35 * k;
        if (near && (!t.detail || t.detail.userData.lite !== wantLite)) {
          const pr = (wantLite ? 1 : 0) * 1e6 + dd; /* full-detail rebuilds near the camera go first */
          if (!nextDetail || pr < nextDetail[0]) nextDetail = [pr, key, t, wantLite];
        }
        if (t.detail) {
          t.detail.visible = near;
          if (!showDetail || dd > Math.max(dR * 1.22, eco ? 3500 : 5600) + T*.65) { disposeGroup(t.detail); t.base.g.remove(t.detail); t.detail = null; }
        }
      }
      let built = false;
      if (nextDetail && !moving) {
        const [, key, t, lite] = nextDetail, d = await buildDetail(key, t.base, lite);
        if (t.detail) { disposeGroup(t.detail); t.base.g.remove(t.detail); }
        t.detail = d; t.base.g.add(d); built = true;
      }
      const r = Math.ceil(radius / T), tx0 = Math.floor(mx / T), tz0 = Math.floor(mz / T), want = [];
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const key = (tx0 + dx) + '_' + (tz0 + dz), dd = dist(key);
        if (dd < radius + T * 0.7 && index.land.has(key) && !tiles.has(key)) want.push([dd, key]);
      }
      want.sort((a, b) => a[0] - b[0]);
      for (const [, key] of want.slice(0, built ? 0 : 1)) {
        const t = { base: null, detail: null }; tiles.set(key, t);
        t.base = await buildTile(key);
        if (t.base) { root.add(t.base.g); stats.tiles++; }
      }
      for (const [key, t] of tiles) {
        if (t.base && dist(key) > radius * 1.5 + T) {
          disposeGroup(t.base.g); root.remove(t.base.g); tiles.delete(key);
          if (footDone.delete(key) && typeof window !== 'undefined' && window.unregisterBldgFoot) window.unregisterBldgFoot(key);
        }
      }
    } finally { busy = false; }
  }

  const tileInfo = () => [...tiles].map(([key, t]) => [key, !!t.base, t.detail ? (t.detail.userData.lite ? 'lite' : 'full') : '-', t.detail ? t.detail.userData.houses : 0]);
  function driveways(x,z){
    const list=[];
    for(const t of tiles.values())for(const p of t.detail?.userData.drives||[]){
      const d=(p.x-x)**2+(p.z-z)**2;
      if(d<=160**2)list.push({...p,d});
    }
    return list.sort((a,b)=>a.d-b.d).slice(0,18);
  }
  return { root, ready, update, blocks, stats, tileInfo, driveways, materials: mats, landmarks: () => (index && index.landmarks) || [] };
}
/* exported for the shader compile test harness */
export { houseWallMaterial, houseRoofMaterial, makeTreeGeos as _makeHouseGeos };
