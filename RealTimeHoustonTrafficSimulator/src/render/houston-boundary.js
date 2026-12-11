/**
 * Houston city limit outline, drawn like a real map boundary.
 * A white casing ribbon under a bright orange core ribbon follows the
 * simplified OpenStreetMap city boundary, so the shape of Houston reads
 * clearly when zoomed out. Fades to a whisper when zoomed in close.
 */
import * as THREE from 'three';
import { HOUSTON_BOUNDARY_RINGS } from './houston-boundary-data.js';

function ribbon(ring, geoToWorld, width, y) {
  const pts = ring.map(([lat, lng]) => geoToWorld(lat, lng));
  const n = pts.length;
  const verts = new Float32Array(n * 2 * 3);
  const idx = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    const o = pts[(i - 1 + n) % n];
    let dx = q.x - o.x, dz = q.z - o.z;
    const m = Math.hypot(dx, dz) || 1;
    dx /= m; dz /= m;
    const rx = -dz, rz = dx;
    verts[(i * 2) * 3] = p.x - rx * width / 2;
    verts[(i * 2) * 3 + 1] = y;
    verts[(i * 2) * 3 + 2] = p.z - rz * width / 2;
    verts[(i * 2 + 1) * 3] = p.x + rx * width / 2;
    verts[(i * 2 + 1) * 3 + 1] = y;
    verts[(i * 2 + 1) * 3 + 2] = p.z + rz * width / 2;
    const a = i * 2, b = i * 2 + 1, c = ((i + 1) % n) * 2, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export function createHoustonBoundary({ parent, geoToWorld }) {
  const group = new THREE.Group();
  group.name = 'houston-city-outline';
  const casingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.85,
    depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xff6a00, transparent: true, opacity: 0.95,
    depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  for (const ring of HOUSTON_BOUNDARY_RINGS) {
    if (!ring || ring.length < 3) continue;
    const casing = new THREE.Mesh(ribbon(ring, geoToWorld, 190, 2.6), casingMat);
    casing.renderOrder = 40;
    casing.frustumCulled = false;
    const core = new THREE.Mesh(ribbon(ring, geoToWorld, 95, 3.1), coreMat);
    core.renderOrder = 41;
    core.frustumCulled = false;
    group.add(casing, core);
  }
  parent.add(group);
  let lastScale = -1;
  return {
    group,
    /* radius is camera distance in world units (metres in Houston mode).
       Full strength zoomed out, gentle when close so it never fights streets. */
    update(radius) {
      const t = Math.max(0, Math.min(1, (radius - 2200) / 7000));
      const scale = 0.18 + 0.82 * t;
      if (Math.abs(scale - lastScale) < 0.02) return;
      lastScale = scale;
      casingMat.opacity = 0.85 * scale;
      coreMat.opacity = 0.95 * scale;
      group.visible = scale > 0.05;
    },
  };
}
