import * as THREE from 'three';

/* Google/Apple-Maps style overview: when zoomed far out the city reads as its road network —
   thin pale-yellow freeways, fainter main roads and route shields — over the satellite-like ground.
   Two ribbon meshes (constant on-screen width via a per-update uniform) + ~40 shield sprites. */
const VERT = `
attribute vec2 side; uniform float uWidth;
void main(){
  vec3 p = position + vec3(side.x, 0.0, side.y) * uWidth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG = `uniform vec3 uCol; uniform float uOpacity; void main(){ gl_FragColor = vec4(uCol, uOpacity); }`;

function ribbons(lines, y) {
  let n = 0;
  for (const l of lines) n += l.length / 2;
  const pos = new Float32Array(n * 2 * 3), side = new Float32Array(n * 2 * 2), idx = [];
  let v = 0;
  for (const p of lines) {
    const m = p.length / 2, v0 = v;
    for (let i = 0; i < m; i++) {
      const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1);
      let dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1];
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      for (let s = 0; s < 2; s++) {
        const sg = s ? 0.5 : -0.5;
        pos[v * 3] = p[i * 2]; pos[v * 3 + 1] = y; pos[v * 3 + 2] = p[i * 2 + 1];
        side[v * 2] = -dz * sg; side[v * 2 + 1] = dx * sg; v++;
      }
      if (i < m - 1) { const q = v0 + i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('side', new THREE.BufferAttribute(side, 2));
  g.setIndex(v > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

/* I-10 / US 290 / TX 288 / BW 8 style shields */
function shieldTex(kind, num) {
  const c = document.createElement('canvas'); c.width = 96; c.height = 96;
  const x = c.getContext('2d');
  x.lineJoin = 'round';
  if (kind === 'I') {
    x.beginPath(); x.moveTo(10, 14); x.quadraticCurveTo(48, 4, 86, 14); x.quadraticCurveTo(92, 62, 48, 92); x.quadraticCurveTo(4, 62, 10, 14); x.closePath();
    x.fillStyle = '#fff'; x.fill();
    x.save(); x.clip(); x.fillStyle = '#1c4fa3'; x.fillRect(0, 30, 96, 70); x.fillStyle = '#c8202c'; x.fillRect(0, 0, 96, 30); x.restore();
    x.fillStyle = '#fff';
  } else if (kind === 'US') {
    x.beginPath(); x.moveTo(12, 10); x.lineTo(84, 10); x.quadraticCurveTo(90, 60, 48, 90); x.quadraticCurveTo(6, 60, 12, 10); x.closePath();
    x.fillStyle = '#fff'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#111'; x.stroke(); x.fillStyle = '#111';
  } else if (kind === 'BW') {
    x.fillStyle = '#2f7a3a'; x.beginPath(); x.roundRect ? x.roundRect(8, 18, 80, 60, 10) : x.rect(8, 18, 80, 60); x.fill(); x.fillStyle = '#fff';
  } else {
    x.fillStyle = '#fff'; x.fillRect(8, 18, 80, 60); x.lineWidth = 5; x.strokeStyle = '#111'; x.strokeRect(8, 18, 80, 60); x.fillStyle = '#111';
  }
  const fs = num.length > 2 ? 32 : 40;
  x.font = '800 ' + fs + 'px Overpass, "Segoe UI", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(num, 48, kind === 'I' ? 58 : 50);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 2;
  return t;
}
function shieldOf(ref) {
  const r = String(ref || '').split(';')[0].trim();
  let m;
  if ((m = /^I (\d+)$/.exec(r))) return ['I', m[1]];
  if ((m = /^US (\d+)$/.exec(r))) return ['US', m[1]];
  if ((m = /^BW (\d+)$/.exec(r))) return ['BW', m[1]];
  if ((m = /^TX (\d+)( Toll)?$/.exec(r))) return ['TX', m[1]];
  return null;
}

export function createHoustonMapRoads({ parent, k = 1, offset = 60, url = '/data/houston/roads-major.json' }) {
  const group = new THREE.Group();
  group.name = 'houston-map-roads';
  group.visible = false;
  parent.add(group);
  const mk = (col) => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, fog: false,
    side: THREE.DoubleSide, uniforms: { uWidth: { value: 20 }, uCol: { value: new THREE.Color(col) }, uOpacity: { value: 0 } },
  });
  const fwyMat = mk(0xf2f0ea), artMat = mk(0xe6e3dc); /* Google satellite view: faint white-grey lines, not coloured */
  const shields = [];
  const X = (v) => (v - offset) * k + offset;
  const ready = fetch(url).then((r) => r.json()).then((d) => {
    const fwy = [], art = [], byRef = new Map();
    for (const r of d.roads || []) {
      const h = r.h;
      if (!r.p || r.p.length < 4 || /_link$/.test(h)) continue;
      const p = new Float32Array(r.p.length);
      for (let i = 0; i < r.p.length; i++) p[i] = X(r.p[i]);
      if (h === 'motorway' || h === 'trunk') {
        fwy.push(p);
        const s = shieldOf(r.r);
        if (s) { const key = s.join(' '); let l = byRef.get(key); if (!l) byRef.set(key, (l = [])); l.push(p[(p.length >> 2) * 2], p[(p.length >> 2) * 2 + 1]); }
      } else if (h === 'primary') art.push(p);
    }
    const a = new THREE.Mesh(ribbons(art, 2), artMat); a.renderOrder = 38; a.frustumCulled = false;
    const f = new THREE.Mesh(ribbons(fwy, 2.2), fwyMat); f.renderOrder = 39; f.frustumCulled = false;
    group.add(a, f);
    /* one shield every ~14 km of each route, at most 48 in total */
    const SP = 14000 * k;
    const texCache = new Map();
    for (const [key, pts] of byRef) {
      const [kind, num] = key.split(' ');
      const placed = [];
      for (let i = 0; i < pts.length && shields.length < 48; i += 2) {
        const x = pts[i], z = pts[i + 1];
        if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < SP)) continue;
        if (shields.some((s) => Math.hypot(s.position.x - x, s.position.z - z) < SP * 0.18)) continue;
        placed.push([x, z]);
        let t = texCache.get(key); if (!t) texCache.set(key, (t = shieldTex(kind, num)));
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false, opacity: 0 }));
        sp.position.set(x, 40, z); sp.renderOrder = 41; sp.scale.set(0.026, 0.026, 1);
        shields.push(sp); group.add(sp);
      }
    }
    return { fwy: fwy.length, art: art.length, shields: shields.length };
  });
  let lastR = -1;
  return {
    group, ready,
    /* radius = orbit distance; the overlay takes over from the 3D roads as they shrink below a pixel */
    update(radius, fovDeg = 50, viewH = 900) {
      if (Math.abs(radius - lastR) < radius * 0.01) return;
      lastR = radius;
      const t = Math.max(0, Math.min(1, (radius - 4500) / 5000));
      group.visible = t > 0.02;
      if (!group.visible) return;
      const px = 2 * radius * Math.tan((fovDeg * Math.PI) / 360) / Math.max(300, viewH); /* world units per screen pixel */
      fwyMat.uniforms.uWidth.value = px * 1.6; artMat.uniforms.uWidth.value = px * 0.9;
      fwyMat.uniforms.uOpacity.value = 0.5 * t; artMat.uniforms.uOpacity.value = 0.22 * t;
      const st = Math.max(0, Math.min(1, (radius - 9000) / 6000));
      for (const s of shields) { s.material.opacity = st; s.visible = st > 0.02; }
    },
  };
}
