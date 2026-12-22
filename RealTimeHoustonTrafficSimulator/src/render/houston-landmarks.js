import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Iconic suburban / bay-area destinations that the OSM skyline pack does not cover.
   Each landmark is built lazily the first time the camera comes within ~14 km, merged into
   ONE facade mesh + ONE parking-lot mesh (2 draw calls), and hidden by distance.
   Coordinates are the OpenStreetMap positions of each venue; layouts are simplified
   from aerial imagery (true metres, x = east, z = south, rotation in degrees). */

const BAY = 3.5, FLOOR = 3.6, TILE = 4; /* window texture holds 4 × 4 bays */
const LOT_W = 10.8, LOT_D = 18; /* parking tile: 4 stalls × (2 rows + aisle) */

function facadeTextures() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), e = document.createElement('canvas'); e.width = e.height = S;
  const y = e.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); y.fillStyle = '#000'; y.fillRect(0, 0, S, S);
  const cw = S / TILE;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < TILE; i++) for (let j = 0; j < TILE; j++) {
    const px = i * cw + 6, py = j * cw + 8, w = cw - 12, h = cw - 15;
    const glass=x.createLinearGradient(px,py,px,py+h);
    glass.addColorStop(0,'#273443');glass.addColorStop(.26,'#506072');glass.addColorStop(1,'#354553');
    x.fillStyle=glass;x.fillRect(px,py,w,h);
    x.fillStyle='rgba(14,21,29,.44)';x.fillRect(px+w*.5,py,1,h);x.fillRect(px-1,py+h,w+2,2);
    if((i+3*j)%5===1){x.fillStyle='rgba(202,203,195,.26)';x.fillRect(px,py,w,h*.5)}
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(px, py, w, 3);
    if (rnd() < 0.37) { y.fillStyle = rnd() < 0.7 ? '#dcc099' : '#c6d3d8'; y.fillRect(px, py, w, h);y.fillStyle='#15181c';y.fillRect(px+w*.5,py,1,h); }
  }
  const t = new THREE.CanvasTexture(c), te = new THREE.CanvasTexture(e);
  for (const k of [t, te]) { k.wrapS = k.wrapT = THREE.RepeatWrapping; k.anisotropy = 4; k.colorSpace = THREE.SRGBColorSpace; }
  return { map: t, emissiveMap: te };
}
function lotTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 108;
  const x = c.getContext('2d');
  x.fillStyle = '#5d6064'; x.fillRect(0, 0, 64, 108);
  for (let i = 0; i < 400; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.05)'; x.fillRect(Math.random() * 64, Math.random() * 108, 2, 2); }
  x.fillStyle = 'rgba(240,240,232,.85)';
  for (let i = 0; i <= 4; i++) { x.fillRect(i * 16 - 1, 0, 2, 33); x.fillRect(i * 16 - 1, 33, 2, 33); }
  x.fillRect(0, 32, 64, 2);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const C = { lime: 0xe0d2ad, cream: 0xe7dcc2, tan: 0xcdb38a, brick: 0xa65b42, red: 0xb5483a, white: 0xf1f0ea, glass: 0x7d98ad,
  dglass: 0x587689, grey: 0xb9bbb8, conc: 0xc9c4b8, roof: 0x9a9890, green: 0x5e7f4c, water: 0x4c6f78, pave: 0xd8d0bf, teal: 0x3e8c88, blue: 0x3b6fb3, gold: 0xd9a64a };

/* part: [type, x, z, w, d, h, colour, rotDeg?, y0?]
   b = windowed block, s = solid block, c = cylinder (w = diameter), k = cone, p = 4-sided pyramid,
   lot = parking, pave = plaza paving, pool = water, wheel = ferris wheel (w = diameter), plane = 747 + shuttle */
const LANDMARKS = [
  { id: 'sltc', n: 'Sugar Land Town Square', d: 'City Hall clock tower · plaza fountain · Marriott · shops & dining', lat: 29.5958, lon: -95.6223, rot: -8,
    parts: [
      ['pave', 0, 10, 92, 70, 0, C.pave], ['pool', 0, 14, 16, 16, 0, C.water], ['c', 0, 14, 6, 6, 2.2, C.lime],
      ['b', 0, -52, 62, 34, 15, C.lime], ['s', 0, -52, 64, 36, 1.2, C.cream, 0, 15], ['b', 0, -66, 9, 9, 30, C.lime], ['p', 0, -66, 10, 10, 8, C.red, 0, 30],
      ['b', -76, 0, 32, 96, 18, C.brick], ['b', 76, 0, 32, 96, 18, C.tan], ['b', -34, 80, 58, 30, 16, C.cream], ['b', 34, 80, 58, 30, 18, C.brick],
      ['b', 130, -40, 34, 58, 31, C.cream], ['s', 130, -40, 36, 60, 2, C.roof, 0, 31],
      ['b', -130, 40, 46, 70, 14, C.conc], ['b', 120, 70, 44, 52, 13, C.conc],
      ['lot', -140, -60, 70, 80, 0], ['lot', 0, 150, 160, 60, 0], ['lot', 145, 135, 70, 70, 0],
    ] },
  { id: 'sfc', n: 'Smart Financial Centre', d: '6,400-seat performing arts venue · Sugar Land', lat: 29.5771, lon: -95.6434, rot: 0,
    parts: [['b', 0, 0, 96, 72, 26, C.cream], ['b', 0, -40, 70, 12, 20, C.glass], ['s', 0, 0, 100, 76, 2, C.roof, 0, 26], ['pave', 0, -62, 90, 26, 0, C.pave],
      ['lot', -130, 40, 120, 150, 0], ['lot', 130, 40, 120, 150, 0]] },
  { id: 'fcm', n: 'First Colony Mall', d: 'Regional mall on US-59 · Sugar Land', lat: 29.5918, lon: -95.6256, rot: -8,
    parts: [['s', 0, 0, 300, 70, 11, C.tan], ['s', -170, 0, 70, 90, 14, C.cream], ['s', 170, 0, 70, 90, 14, C.cream], ['s', 0, 55, 80, 60, 13, C.conc],
      ['s', 0, 0, 30, 30, 18, C.glass], ['lot', 0, -130, 420, 120, 0], ['lot', 0, 150, 420, 110, 0]] },
  { id: 'katy', n: 'Katy Mills', d: '1.3M sq ft outlet mall · Bass Pro Shops · AMC · Katy', lat: 29.7756, lon: -95.8094, rot: 0,
    parts: [['s', 0, 0, 440, 64, 11, C.cream], ['s', -250, 40, 80, 150, 12, C.tan], ['s', 250, 40, 80, 150, 12, C.tan], ['s', -120, 70, 90, 80, 12, C.conc],
      ['s', 120, 70, 90, 80, 13, C.conc], ['s', 0, 60, 70, 60, 16, C.cream], ['s', -250, -60, 70, 70, 15, C.green],
      ['s', 0, -36, 26, 10, 19, C.red], ['s', -150, -36, 22, 10, 17, C.teal], ['s', 150, -36, 22, 10, 17, C.gold],
      ['lot', 0, -170, 640, 200, 0], ['lot', -380, 60, 150, 320, 0], ['lot', 380, 60, 150, 320, 0], ['lot', 0, 220, 520, 130, 0]] },
  { id: 'tw', n: 'The Woodlands Town Center', d: 'Waterway towers · Woodlands Mall · Waterway Square', lat: 30.1622, lon: -95.4600, rot: 0,
    parts: [['b', -20, 0, 34, 34, 126, C.dglass], ['b', 40, 34, 34, 34, 126, C.dglass], ['s', -20, 0, 26, 26, 6, C.grey, 0, 126], ['s', 40, 34, 26, 26, 6, C.grey, 0, 126],
      ['b', -90, 70, 50, 26, 40, C.cream], ['b', 110, -40, 44, 30, 52, C.glass], ['pool', 40, -70, 220, 16, 0, C.water], ['lot', -100, -60, 90, 90, 0]] },
  { id: 'twm', n: 'The Woodlands Mall', d: 'Regional mall on the Waterway', lat: 30.1650, lon: -95.4563, rot: 0,
    parts: [['s', 0, 0, 280, 70, 12, C.tan], ['s', -160, 0, 70, 100, 15, C.cream], ['s', 160, 0, 70, 100, 15, C.cream], ['s', 0, 0, 34, 34, 18, C.glass],
      ['lot', 0, -130, 380, 110, 0], ['lot', 0, 140, 380, 100, 0]] },
  { id: 'cwm', n: 'Cynthia Woods Mitchell Pavilion', d: '16,500-seat amphitheater · The Woodlands', lat: 30.1614, lon: -95.4642, rot: 30,
    parts: [['s', 0, 0, 70, 50, 2.5, C.conc], ['s', 0, -20, 74, 6, 26, C.white], ['s', 0, 6, 76, 50, 1.6, C.white, 0, 24], ['c', -36, 28, 1.2, 1.2, 24, C.grey], ['c', 36, 28, 1.2, 1.2, 24, C.grey],
      ['pave', 0, 70, 150, 70, 0, C.green]] },
  { id: 'kemah', n: 'Kemah Boardwalk', d: 'Landry’s waterfront · rides, restaurants & Gulf views · Galveston Bay', lat: 29.5470, lon: -95.0179, rot: 0,
    parts: [['pave', 0, 0, 260, 120, 0.6, 0x9a8466], ['wheel', 70, 10, 30, 3, 34, C.white], ['b', -80, -30, 46, 26, 9, C.cream], ['s', -80, -30, 48, 28, 3, C.red, 0, 9],
      ['b', -20, -40, 40, 22, 9, C.white], ['s', -20, -40, 42, 24, 3, C.blue, 0, 9], ['b', 30, -40, 34, 22, 9, C.gold], ['s', 30, -40, 36, 24, 3, C.teal, 0, 9],
      ['b', -110, 20, 30, 40, 12, C.white], ['s', 120, -20, 36, 36, 22, 0x8a6a48], ['c', 0, 30, 5, 5, 26, C.white], ['k', 0, 30, 7, 7, 5, C.red, 0, 26],
      ['lot', -40, -110, 220, 70, 0]] },
  { id: 'sch', n: 'Space Center Houston', d: 'NASA Johnson Space Center visitor center · Independence Plaza (Shuttle on 747)', lat: 29.5513, lon: -95.0974, rot: 0,
    parts: [['b', 0, 0, 120, 70, 16, C.white], ['s', 0, 0, 124, 74, 2, C.grey, 0, 16], ['s', -20, -36, 50, 6, 22, C.blue], ['plane', 40, 90, 0, 0, 22, C.white, 20],
      ['lot', 0, -140, 240, 140, 0]] },
  { id: 'rocket', n: 'Rocket Park · Saturn V', d: 'Saturn V moon rocket hall at NASA JSC', lat: 29.5541, lon: -95.0942, rot: 30,
    parts: [['s', 0, 0, 125, 34, 16, C.white], ['k', 0, 0, 125, 34, 0, C.white], ['c', -62, 40, 2, 2, 25, C.white], ['k', -62, 40, 3, 3, 6, C.red, 0, 25]] },
  { id: 'moody', n: 'Moody Gardens', d: 'Rainforest, Aquarium & Discovery pyramids · Galveston', lat: 29.2750, lon: -94.8525, rot: 0,
    parts: [['p', 0, -10, 62, 62, 36, 0x6fa6c8], ['p', 110, 30, 62, 62, 36, 0x4f86b0], ['p', -100, 50, 44, 44, 26, C.white],
      ['b', 40, 120, 60, 40, 30, C.cream], ['lot', 0, 170, 240, 90, 0], ['pool', -80, -80, 120, 50, 0, 0x5aa9b3]] },
  { id: 'pier', n: 'Galveston Pleasure Pier', d: 'Historic pier rides over the Gulf · Seawall Blvd', lat: 29.2866, lon: -94.7899, rot: -40,
    parts: [['s', 0, 0, 40, 330, 7, 0x8d7a60], ['wheel', 0, 60, 30, 3, 33, C.white], ['s', 0, 130, 30, 40, 13, C.red, 0, 7], ['s', 0, -40, 26, 30, 10, C.white, 0, 7]] },
  { id: 'baybrook', n: 'Baybrook Mall', d: 'Regional mall · Webster / Friendswood', lat: 29.5444, lon: -95.1496, rot: 0,
    parts: [['s', 0, 0, 320, 70, 11, C.cream], ['s', -180, 0, 70, 100, 14, C.tan], ['s', 180, 0, 70, 100, 14, C.tan], ['s', 0, 0, 30, 30, 17, C.glass],
      ['lot', 0, -140, 420, 120, 0], ['lot', 0, 150, 420, 110, 0]] },
  { id: 'willow', n: 'Willowbrook Mall', d: 'Regional mall · FM 1960 & SH 249', lat: 29.9600, lon: -95.5390, rot: 0,
    parts: [['s', 0, 0, 300, 70, 11, C.tan], ['s', -170, 0, 70, 100, 14, C.cream], ['s', 170, 0, 70, 100, 14, C.cream], ['s', 0, 60, 80, 60, 13, C.conc],
      ['lot', 0, -140, 400, 120, 0], ['lot', 0, 160, 400, 100, 0]] },
  { id: 'pearland', n: 'Pearland Town Center', d: 'Open-air lifestyle centre · SH 288', lat: 29.5530, lon: -95.3939, rot: 0,
    parts: [['b', -60, 0, 40, 160, 10, C.brick], ['b', 60, 0, 40, 160, 10, C.cream], ['pave', 0, 0, 80, 160, 0, C.pave], ['b', 0, -110, 100, 30, 12, C.tan],
      ['lot', -170, 0, 140, 260, 0], ['lot', 170, 0, 140, 260, 0]] },
  { id: 'hpo', n: 'Houston Premium Outlets', d: '145-store outlet centre · Cypress', lat: 29.9971, lon: -95.7571, rot: 0,
    parts: [['s', -70, 0, 34, 220, 8, C.cream], ['s', 70, 0, 34, 220, 8, C.cream], ['pave', 0, 0, 106, 220, 0, C.pave], ['s', 0, -120, 70, 20, 12, C.tan],
      ['lot', -190, 0, 160, 300, 0], ['lot', 190, 0, 160, 300, 0]] },
  { id: 'deer', n: 'Deerbrook Mall', d: 'Regional mall · Humble', lat: 30.0094, lon: -95.2698, rot: 0,
    parts: [['s', 0, 0, 280, 70, 11, C.tan], ['s', -160, 0, 70, 100, 14, C.cream], ['s', 160, 0, 70, 100, 14, C.cream], ['lot', 0, -140, 380, 120, 0], ['lot', 0, 150, 380, 100, 0]] },
  { id: 'typhoon', n: 'Typhoon Texas', d: 'Water park · Katy', lat: 29.7794, lon: -95.8040, rot: 0,
    parts: [['pool', 0, 0, 120, 70, 0, 0x45b4c7], ['pool', -80, 50, 60, 30, 0, 0x45b4c7], ['s', 70, -40, 14, 14, 22, C.gold], ['s', 90, -20, 8, 30, 16, C.teal],
      ['s', -60, -50, 40, 20, 7, C.white], ['lot', 0, -130, 260, 90, 0]] },
  { id: 'ecorr', n: 'Energy Corridor', d: 'Energy company campuses along I-10 at Eldridge Parkway', lat: 29.7820, lon: -95.6260, rot: 0,
    parts: [['b', -150, -60, 46, 46, 70, C.glass], ['b', -60, -80, 40, 60, 52, C.dglass], ['b', 40, -60, 50, 40, 82, C.glass], ['b', 140, -80, 44, 44, 60, C.cream],
      ['b', -110, 70, 52, 40, 45, C.dglass], ['b', 90, 70, 40, 40, 66, C.glass], ['lot', -20, 10, 140, 60, 0], ['b', 210, 30, 44, 60, 28, C.conc]] },
];

export function createHoustonLandmarks({ parent, geoToWorld, blocked = null, register = null, buildR = 14000, hideR = 26000, base = '/data/houston/' }) {
  /* every drawn carriageway (local + minor tiles + major roads) around a site, rasterised once into a 4 m grid */
  let idxP = null, majP = null;
  const getIdx = () => idxP || (idxP = fetch(base + 'tiles/index.json').then((r) => r.json()).then((d) => ({ T: d.tile, local: new Set(d.layers.local || []), minor: new Set(d.layers.minor || []) })).catch(() => null));
  const getMaj = () => majP || (majP = fetch(base + 'roads-major.json').then((r) => r.json()).then((d) => d.roads || []).catch(() => []));
  const CELL = 4, ck = (gx, gz) => gx * 1000003 + gz;
  async function roadGrid(cx, cz, R) {
    const occ = new Set(), idx = await getIdx(); if (!idx) return null;
    const x0 = cx - R, x1 = cx + R, z0 = cz - R, z1 = cz + R, T = idx.T, jobs = [];
    for (let tx = Math.floor(x0 / T); tx <= Math.floor(x1 / T); tx++) for (let tz = Math.floor(z0 / T); tz <= Math.floor(z1 / T); tz++) {
      const k = tx + '_' + tz;
      for (const layer of ['local', 'minor']) if (idx[layer].has(k)) jobs.push(fetch(base + 'tiles/' + layer + '/' + k + '.json').then((r) => r.json()).then((d) => d.roads || []).catch(() => []));
    }
    const roads = (await Promise.all(jobs)).flat().concat(await getMaj());
    for (const r of roads) {
      const p = r.p, rad = (r.w || 7) / 2 + 2.5, Rc = Math.ceil(rad / CELL) + 1, rr = (rad + CELL * 0.35) ** 2;
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1];
        if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (az < z0 && bz < z0) || (az > z1 && bz > z1)) continue;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / CELL));
        for (let j = 0; j <= n; j++) {
          const qx = ax + (bx - ax) * j / n, qz = az + (bz - az) * j / n, gx = Math.floor(qx / CELL), gz = Math.floor(qz / CELL);
          for (let dx = -Rc; dx <= Rc; dx++) for (let dz = -Rc; dz <= Rc; dz++) {
            const ex = (gx + dx + 0.5) * CELL - qx, ez = (gz + dz + 0.5) * CELL - qz;
            if (ex * ex + ez * ez <= rr) occ.add(ck(gx + dx, gz + dz));
          }
        }
      }
    }
    return occ;
  }
  const { map, emissiveMap } = facadeTextures();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map, emissiveMap, emissive: 0xffc98a, emissiveIntensity: 0 });
  const lotMat = new THREE.MeshLambertMaterial({ map: lotTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const group = new THREE.Group(); group.name = 'houston-landmarks'; parent.add(group);
  const sites = LANDMARKS.map((L) => { const w = geoToWorld(L.lat, L.lon); return { L, x: w.x, z: w.z, built: false, mesh: null, lot: null, boxes: [] }; });
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

  function paint(g, col) {
    _c.set(col);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  }
  function solidUV(g) { const uv = g.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.02, 0.02); return g; }
  /* BoxGeometry face order +x −x +y −y +z −z, 4 verts each: windows on walls, plain roof */
  function windowBox(w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    const fw = [d, d, 0, 0, w, w];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (!fw[f]) { uv.setXY(i, 0.02, 0.02); continue; }
      uv.setXY(i, uv.getX(i) * fw[f] / (BAY * TILE), uv.getY(i) * h / (FLOOR * TILE));
    }
    return g;
  }
  function place(g, x, y, z, rot) { _e.set(0, rot, 0); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _s); g.applyMatrix4(_m); return g; }
  function plane747(col) {
    const parts = [];
    const fus = new THREE.CylinderGeometry(3.2, 3.2, 70, 10); fus.rotateX(Math.PI / 2); parts.push(paint(solidUV(fus), col));
    const nose = new THREE.SphereGeometry(3.2, 10, 6); nose.translate(0, 0, -35); parts.push(paint(solidUV(nose), col));
    const wing = new THREE.BoxGeometry(64, 0.8, 11); wing.translate(0, -1, 4); parts.push(paint(solidUV(wing), col));
    const tail = new THREE.BoxGeometry(0.8, 14, 9); tail.translate(0, 8, 32); parts.push(paint(solidUV(tail), col));
    const stab = new THREE.BoxGeometry(22, 0.6, 6); stab.translate(0, 1, 33); parts.push(paint(solidUV(stab), col));
    const orb = new THREE.CylinderGeometry(2.6, 2.6, 34, 10); orb.rotateX(Math.PI / 2); orb.translate(0, 7, 4); parts.push(paint(solidUV(orb), 0xf4f4f0));
    const ow = new THREE.BoxGeometry(24, 0.6, 14); ow.translate(0, 5.5, 10); parts.push(paint(solidUV(ow), 0x2a2a2a));
    const of = new THREE.BoxGeometry(0.6, 9, 6); of.translate(0, 12, 19); parts.push(paint(solidUV(of), 0xf4f4f0));
    const g = mergeGeometries(parts); parts.forEach((p) => p.dispose()); return g;
  }
  function wheel(dia, col) {
    const parts = [], r = dia / 2;
    const rim = new THREE.TorusGeometry(r, 0.7, 5, 28); parts.push(paint(solidUV(rim), col));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, sp = new THREE.BoxGeometry(0.4, r, 0.4); sp.translate(0, r / 2, 0); sp.rotateZ(a); parts.push(paint(solidUV(sp), 0xc8ccd0));
      const cab = new THREE.BoxGeometry(2.4, 2.6, 2.2); cab.translate(Math.sin(-a) * r, Math.cos(a) * r - 1.3, 0); parts.push(paint(solidUV(cab), [0xc23a2c, 0x2b5ea8, 0xd9a91f, 0x1d7a4f][i % 4]));
    }
    const leg = new THREE.BoxGeometry(1.2, r + 2, 1.2); leg.translate(-3, -(r + 2) / 2, 2); leg.rotateZ(0.12); parts.push(paint(solidUV(leg), 0x8d9399));
    const leg2 = leg.clone(); leg2.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); parts.push(leg2);
    const g = mergeGeometries(parts); parts.forEach((p) => p.dispose()); return g;
  }

  async function build(S) {
    S.built = true;
    let occ = null; try { occ = await roadGrid(S.x, S.z, 560); } catch (e) { occ = null; }
    const { L } = S, R = ((L.rot || 0) * Math.PI) / 180, cs = Math.cos(R), sn = Math.sin(R);
    const geos = [], lots = [];
    const toW = (lx, lz) => [S.x + lx * cs + lz * sn, S.z - lx * sn + lz * cs];
    let seed = (S.x * 13 + S.z * 7) | 0; const rnd = () => ((seed = (seed * 16807 + 11) % 2147483647) & 0xffff) / 65536;
    /* footprint test: sample the whole rotated rectangle (every ~12 m), not just its centre, so nothing straddles a road */
    const clearRect = (x, z, w, d, rot) => {
      const c = Math.cos(rot), s2 = Math.sin(rot), nx = Math.max(1, Math.ceil(w / 3)), nz = Math.max(1, Math.ceil(d / 3));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const ax = (i / nx - 0.5) * w, az = (j / nz - 0.5) * d, px = x + ax * c + az * s2, pz = z - ax * s2 + az * c;
        if (occ ? occ.has(ck(Math.floor(px / CELL), Math.floor(pz / CELL))) : (blocked && blocked(px, pz, 0))) return false;
      }
      return true;
    };
    /* a piece that lands on a street slides (up to 40 m) or shrinks to the nearest clear spot inside its block; dropped only if none */
    const hitsBox = (x, z, w, d, rot) => {
      const c = Math.abs(Math.cos(rot)), s2 = Math.abs(Math.sin(rot)), ex = c * w / 2 + s2 * d / 2, ez = s2 * w / 2 + c * d / 2;
      for (const b of S.boxes) if (x + ex > b.minX + 1 && x - ex < b.maxX - 1 && z + ez > b.minZ + 1 && z - ez < b.maxZ - 1) return true;
      return false;
    };
    let solidNow = false;
    const ok = (x, z, w, d, rot) => clearRect(x, z, w, d, rot) && !(solidNow && hitsBox(x, z, w, d, rot));
    const fit = (x, z, w, d, rot) => {
      if (ok(x, z, w, d, rot)) return [x, z, 1];
      for (const sc of [1, 0.8, 0.62]) for (let r = 6; r <= 40; r += 6) for (let a = 0; a < 8; a++) {
        const nx = x + Math.cos(a * Math.PI / 4) * r, nz = z + Math.sin(a * Math.PI / 4) * r;
        if (ok(nx, nz, w * sc, d * sc, rot)) return [nx, nz, sc];
      }
      return null;
    };
    let shift = [0, 0, 1];
    const retail=['sltc','fcm','katy','twm','baybrook','willow','deer'].includes(L.id);
    const pieces=retail?L.parts.flatMap(p=>{
      const [kind,x,z,w,d,h,color,rot=0,base=0]=p;
      if(kind!=='b'||base||rot||w<24||d<20)return [p];
      const out=[p,['s',x,z,w+.65,d+.65,.46,0xe6d5b8,0,h]];
      for(const side of [-1,1]){
        const deep=L.id==='sltc'&&Math.abs(x)===76;
        const span=deep?d:w,N=Math.floor(span/10);
        for(let i=0;i<N;i++){
          const a=span*((i+.5)/N-.5),l=span/N-.6;
          for(const [height,depth,y,c] of [[3.35,.32,.22,0x263f4c],[.32,2.65,3.67,[0x335955,0x78352c,0xd5b57b][i%3]]]){
            out.push(['s',x+(deep?side*w/2:a),z+(deep?a:side*d/2),deep?depth:l,deep?l:depth,height,c,0,y]);
          }
        }
      }
      return out;
    }):L.parts;
    for (const p of pieces) {
      const [type, lx, lz, w0, d0, h, col, prot = 0, y0 = 0] = p;
      let [x, z] = toW(lx, lz), w = w0, d = d0; const rot = R + (prot * Math.PI) / 180;
      if (type === 's' || type === 'b' || type === 'c' || type === 'pave' || type === 'pool' || type === 'p' || type === 'k' || type === 'wheel' || type === 'plane') {
        if (!y0) { solidNow = type !== 'pave' && type !== 'pool'; const f = fit(x, z, type === 'plane' ? 70 : w, type === 'plane' ? 72 : d, rot); if (!f) { shift = null; continue; } shift = [f[0] - x, f[1] - z, f[2]]; }
        else if (!shift) continue;
        x += shift[0]; z += shift[1]; w *= shift[2]; d *= shift[2];
      }
      const solid = type !== 'lot' && type !== 'pave' && type !== 'pool' && !y0;
      /* never build over a freeway / street that runs through the site */
      let g = null;
      if (type === 'b') g = paint(windowBox(w, h, d), col), g.translate(0, h / 2 + y0, 0);
      else if (type === 's') g = paint(solidUV(new THREE.BoxGeometry(w, h, d)), col), g.translate(0, h / 2 + y0, 0);
      else if (type === 'c') g = paint(solidUV(new THREE.CylinderGeometry(w / 2, w / 2, h, 14)), col), g.translate(0, h / 2 + y0, 0);
      else if (type === 'k') { if (h) g = paint(solidUV(new THREE.ConeGeometry(w / 2, h, 14)), col), g.translate(0, h / 2 + y0, 0);
        else { g = new THREE.CylinderGeometry(d / 2, d / 2, w, 14, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); g = paint(solidUV(g), col); g.translate(0, 16, 0); g.scale(1, 0.5, 1); g.translate(0, 8, 0); } }
      else if (type === 'p') g = paint(solidUV(new THREE.ConeGeometry(w * 0.7071, h, 4, 1)), col), g.rotateY(Math.PI / 4), g.translate(0, h / 2 + y0, 0);
      else if (type === 'pave' || type === 'pool') { g = paint(solidUV(new THREE.PlaneGeometry(w, d)), col); g.rotateX(-Math.PI / 2); g.translate(0, type === 'pool' ? 0.35 + h : 0.22 + h, 0); }
      else if (type === 'wheel') g = wheel(w, col), g.translate(0, h, 0);
      else if (type === 'plane') g = plane747(col), g.translate(0, h, 0), (() => { const t = paint(solidUV(new THREE.BoxGeometry(5, h - 3, 5)), C.grey); t.translate(0, (h - 3) / 2, 0); geos.push(place(t, x, 0, z, rot)); })();
      else if (type === 'lot') {
        /* parking is laid as ~43 m x 36 m bays; bays that would cover a road are left out, so lots wrap around streets */
        const bw = LOT_W * 4, bd = LOT_D * 2, nbx = Math.max(1, Math.round(w / bw)), nbz = Math.max(1, Math.round(d / bd));
        const cols = [0xeeeeea, 0x1d1f22, 0x8c9096, 0xb8bcc2, 0x7a1f22, 0x2b4a7a, 0x4a4f55];
        for (let bi = 0; bi < nbx; bi++) for (let bj = 0; bj < nbz; bj++) {
          const ox = (bi + 0.5) * w / nbx - w / 2, oz = (bj + 0.5) * d / nbz - d / 2, cw = w / nbx, cd = d / nbz;
          const bx = x + ox * Math.cos(rot) + oz * Math.sin(rot), bz = z - ox * Math.sin(rot) + oz * Math.cos(rot);
          if (!clearRect(bx, bz, cw, cd, rot)) continue;
          const lg = new THREE.PlaneGeometry(cw, cd), uv = lg.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * cw / LOT_W, uv.getY(i) * cd / LOT_D);
          lg.rotateX(-Math.PI / 2); lg.translate(0, 0.18, 0); lots.push(place(lg, bx, 0, bz, rot));
          /* ~55 % of stalls taken; merged boxes, no extra draw calls */
          for (let row = -cd / 2 + 4; row < cd / 2 - 3; row += LOT_D / 2) {
            for (let sx = -cw / 2 + 1.4; sx < cw / 2 - 1.4; sx += LOT_W / 4) {
              if (rnd() > 0.55) continue;
              const car = paint(solidUV(new THREE.BoxGeometry(1.9, 1.45, 4.5)), cols[(rnd() * cols.length) | 0]);
              car.translate(sx, 0.9, row);
              geos.push(place(car, bx, 0, bz, rot));
            }
          }
        }
        continue;
      }
      if (!g) continue;
      geos.push(place(g, x, 0, z, rot));
      if (solid && (type === 's' || type === 'b' || type === 'c' || type === 'p' || type === 'plane')) {
        const hw = type === 'plane' ? 34 : w / 2, hd = type === 'plane' ? 36 : d / 2;
        const ex = Math.abs(cs) * hw + Math.abs(sn) * hd, ez = Math.abs(sn) * hw + Math.abs(cs) * hd;
        S.boxes.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, top: h + y0 + 4 });
        if (register) register(x, z, ex, ez);
      } else if (y0 && S.boxes.length) { const b = S.boxes[S.boxes.length - 1]; b.top = Math.max(b.top, h + y0); }
    }
    if (geos.length && !disposed) {
      const g = mergeGeometries(geos); geos.forEach((x) => x.dispose()); g.computeBoundingSphere();
      S.mesh = new THREE.Mesh(g, mat); S.mesh.castShadow = true; S.mesh.receiveShadow = true; S.mesh.matrixAutoUpdate = false; group.add(S.mesh);
      S.mesh.userData.info = { n: L.n, d: L.d };
    }
    if (lots.length && !disposed) {
      const g = mergeGeometries(lots); lots.forEach((x) => x.dispose()); g.computeBoundingSphere();
      S.lot = new THREE.Mesh(g, lotMat); S.lot.receiveShadow = true; S.lot.matrixAutoUpdate = false; group.add(S.lot);
    }
  }
  const near = (S, x, z, pad) => Math.abs(x - S.x) < 700 + pad && Math.abs(z - S.z) < 700 + pad;
  function occupied(x, z, pad = 0) {
    for (const S of sites) if (near(S, x, z, pad)) {
      if (!S.built) { if (Math.hypot(x - S.x, z - S.z) < 260 + pad) return true; continue; }
      for (const b of S.boxes) if (x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) return true;
    }
    return false;
  }
  function topAt(x, z, pad = 0) {
    let top = 0;
    for (const S of sites) if (S.built && near(S, x, z, pad)) for (const b of S.boxes) if (b.top > top && x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) top = b.top;
    return top;
  }
  /* houses / trees from the land layer stay off whole sites (lots included) */
  function excl(x, z) {
    for (const S of sites) { if (Math.abs(x - S.x) < 420 && Math.abs(z - S.z) < 420) return true; }
    return false;
  }
  let builtThisTick = 0, disposed = false, building = 0;
  function update(camX, camZ, camY) {
    builtThisTick = 0;
    for (const S of sites) {
      const d = Math.hypot(S.x - camX, S.z - camZ, camY * 0.5);
      if (!S.built && d < buildR && builtThisTick < 1 && building < 1) { building++; builtThisTick++; build(S).catch(() => {}).finally(() => building--); }
      const vis = d < hideR;
      if (S.mesh && S.mesh.visible !== vis) S.mesh.visible = vis;
      if (S.lot && S.lot.visible !== (d < hideR * 0.6)) S.lot.visible = d < hideR * 0.6;
    }
  }
  function setNight(f) { mat.emissiveIntensity = Math.max(0, Math.min(1, f)) * 0.85; }
  function pick(ray) {
    let best = null, bestD = Infinity; const box = new THREE.Box3(), hit = new THREE.Vector3();
    for (const S of sites) if (S.built&&S.mesh?.visible) for (const b of S.boxes) {
      box.min.set(b.minX, 0, b.minZ); box.max.set(b.maxX, b.top, b.maxZ);
      if (ray.intersectBox(box, hit)) { const dd = hit.distanceToSquared(ray.origin); if (dd < bestD) { bestD = dd; best = S; } }
    }
    return best ? { info: { n: best.L.n, d: best.L.d }, x: best.x, z: best.z, distance: Math.sqrt(bestD) } : null;
  }
  return { group, sites, update, occupied, topAt, excl, setNight, pick, list: LANDMARKS.map((L) => ({ n: L.n, lat: L.lat, lon: L.lon })) };
}
