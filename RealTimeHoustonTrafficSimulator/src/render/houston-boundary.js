import * as THREE from 'three';
import { HOUSTON_BOUNDARY_RINGS } from './houston-boundary-data.js';

/* Google/Apple-Maps style city-limit line: one draw call per ring, constant on-screen width
   (vertex shader scales the ribbon with camera distance) and a dashed core. */
const VERT = `
attribute vec2 side; attribute float dist;
uniform float uWidth; varying float vDist;
void main(){
  vec3 p = position + vec3(side.x, 0.0, side.y) * uWidth;
  vDist = dist;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG = `
uniform vec3 uCore; uniform vec3 uCase; uniform float uOpacity; uniform float uDash;
varying float vDist;
void main(){
  float d = fract(vDist / uDash);
  vec3 c = d < 0.62 ? uCore : uCase;
  gl_FragColor = vec4(c, uOpacity);
}`;

function ribbon(ring, geoToWorld, y) {
  const pts = ring.map(([lat, lng]) => geoToWorld(lat, lng));
  const n = pts.length;
  const pos = new Float32Array((n + 1) * 2 * 3), side = new Float32Array((n + 1) * 2 * 2), dist = new Float32Array((n + 1) * 2);
  const idx = [];
  let acc = 0;
  for (let j = 0; j <= n; j++) {
    const i = j % n, p = pts[i], q = pts[(i + 1) % n], o = pts[(i - 1 + n) % n];
    if (j > 0) { const pp = pts[(j - 1) % n]; acc += Math.hypot(p.x - pp.x, p.z - pp.z); }
    let dx = q.x - o.x, dz = q.z - o.z; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
    const rx = -dz, rz = dx;
    for (let s = 0; s < 2; s++) {
      const v = j * 2 + s, sg = s ? 0.5 : -0.5;
      pos[v * 3] = p.x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = p.z;
      side[v * 2] = rx * sg; side[v * 2 + 1] = rz * sg; dist[v] = acc;
    }
    if (j < n) { const a = j * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('side', new THREE.BufferAttribute(side, 2));
  g.setAttribute('dist', new THREE.BufferAttribute(dist, 1));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

/* map-style place label: dark slate text with a white halo, no box (like Google/Apple Maps) */
function mapLabel(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
  const x = c.getContext('2d');
  x.font = '700 120px Overpass, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (x.letterSpacing != null) x.letterSpacing = '0.12em';
  x.lineJoin = 'round'; x.lineWidth = 18; x.strokeStyle = 'rgba(255,255,255,0.92)';
  x.strokeText(text, 512, 100); x.fillStyle = '#3c4350'; x.fillText(text, 512, 100);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0 }));
  sp.userData.aspect = c.width / c.height;
  return sp;
}

export function createHoustonBoundary({ parent, geoToWorld }) {
  const group = new THREE.Group();
  group.name = 'houston-city-outline';
  const mk = (core, cas, dash) => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false,
    side: THREE.DoubleSide, fog: false,
    uniforms: { uWidth: { value: 40 }, uCore: { value: new THREE.Color(core) }, uCase: { value: new THREE.Color(cas) },
      uOpacity: { value: 0 }, uDash: { value: dash } },
  });
  const haloMat = mk(0xffffff, 0xffffff, 1e9);
  const lineMat = mk(0xd93a5c, 0xf2a7b8, 900);
  for (const ring of HOUSTON_BOUNDARY_RINGS) {
    if (!ring || ring.length < 3) continue;
    const g = ribbon(ring, geoToWorld, 4);
    const halo = new THREE.Mesh(g, haloMat); halo.renderOrder = 40; halo.frustumCulled = false;
    const line = new THREE.Mesh(g, lineMat); line.renderOrder = 41; line.frustumCulled = false;
    group.add(halo, line);
  }
  const c = geoToWorld(29.7604, -95.3698), cx = c.x, cz = c.z;
  const tag = mapLabel('HOUSTON'); tag.position.set(cx, 50, cz); tag.renderOrder = 42; group.add(tag);
  group.visible = false;
  parent.add(group);
  let last = -1, lastR = -1;
  return {
    group,
    /* radius = orbit distance; fades in from ~2.6 km up so it never cuts through streets */
    update(radius) {
      const t = Math.max(0, Math.min(1, (radius - 2600) / 2600));
      if (Math.abs(t - last) < 0.01 && Math.abs(radius - lastR) < radius * 0.02) return;
      last = t; lastR = radius;
      const px = radius * 0.0028; /* ≈ 3 px on a 1080p view */
      lineMat.uniforms.uWidth.value = px; haloMat.uniforms.uWidth.value = px * 2.2;
      lineMat.uniforms.uOpacity.value = 0.95 * t; haloMat.uniforms.uOpacity.value = 0.55 * t;
      lineMat.uniforms.uDash.value = Math.max(300, radius * 0.06);
      /* label only once the city reads as a whole (≳12 km up), ~4% of the view tall */
      const lt = Math.max(0, Math.min(1, (radius - 9000) / 9000));
      tag.material.opacity = lt; tag.visible = lt > 0.02;
      const h = radius * 0.035; tag.scale.set(h * tag.userData.aspect, h, 1);
      group.visible = t > 0.02;
    },
  };
}
