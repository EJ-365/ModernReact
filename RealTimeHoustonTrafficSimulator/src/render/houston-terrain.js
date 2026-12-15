/**
 * Real Houston topography from USGS 3DEP bare-earth elevation (Mapzen/AWS Terrain Tiles, z13 ≈ 17 m, baked by
 * scripts/bake-terrain.py into public/data/houston/terrain/).
 *
 * Houston is a coastal plain: ~0–5 m at the bay rising to ~75 m past Waller/Tomball (≈0.05 % slope — invisible at
 * driving scale). What you actually see is the drainage cut into that plain: bayou gullies 4–12 m deep (Buffalo, Brays,
 * White Oak, Sims, Greens, Hunting, Cypress, Spring Creek), detention basins, reservoirs and the Ship Channel. So the
 * relief texture stores "depth below the local upland" (0 … −16 m, 40 m cells), zeroed under every at-grade road so
 * streets, traffic and buildings stay on their grades while bridges span the cuts.
 *
 * Everything is GPU-side: one 3.8k×3.7k R8 texture, displaced in the vertex shader of the near ground grid, land cover,
 * water ribbons, trees and houses. No per-frame CPU work; the near grid only moves when the camera crosses a 400 m step.
 * The absolute elevation grid (400 m, decimetres) feeds the HUD "elev ft" readout.
 */
import * as THREE from 'three';

const GLSL_FN = /* glsl */`
uniform sampler2D uHtsRel; uniform vec4 uHtsRelO; uniform float uHtsRelOn; uniform vec4 uHtsNear;
float htsRelief(vec2 xz){
  vec2 uv=(xz-uHtsRelO.xy)*uHtsRelO.zw;
  if(uHtsRelOn<0.5||uHtsNear.z<0.0||uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0)return 0.0;
  /* relief eases to zero before the near grid's edge (and when the camera climbs), so there is no visible square */
  float e=max(abs(xz.x-uHtsNear.x),abs(xz.y-uHtsNear.y));
  return -texture2D(uHtsRel,uv).r*15.9375*(1.0-smoothstep(uHtsNear.z-2400.0,uHtsNear.z-200.0,e))*uHtsNear.w;
}`;

export function createHoustonTerrain({ scene, groundMesh = null, base = '/data/houston/terrain/', near = 16000, seg = 320, step = 400 }) {
  const uniforms = {
    uHtsRel: { value: null },
    uHtsRelO: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHtsRelOn: { value: 0 },
    uHtsNear: { value: new THREE.Vector4(0, 0, -1, 0) },
  };
  let elev = null, elevMeta = null, info = null;
  const patched = new Set();

  /** mode: 'flat' (horizontal surface: displace each vertex + tilt normal), 'clip' (flat + discard where it would float
   *  over a cut it can't follow, e.g. a big park polygon), 'inst' (instanced object rides down as a whole) */
  function patch(mat, mode = 'flat', shade = false) {
    if (!mat || patched.has(mat)) return mat;
    patched.add(mat);
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, uniforms);
      const inst = mode === 'inst';
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + GLSL_FN + '\nvarying float vHtsD; varying vec2 vHtsXZ;')
        .replace('#include <beginnormal_vertex>', inst ? '#include <beginnormal_vertex>' : `#include <beginnormal_vertex>
{ vec2 nxz=(modelMatrix*vec4(position,1.0)).xz; const float e=30.0;
  vec3 nw=normalize(vec3(htsRelief(nxz-vec2(e,0.0))-htsRelief(nxz+vec2(e,0.0)),2.0*e,htsRelief(nxz-vec2(0.0,e))-htsRelief(nxz+vec2(0.0,e))));
  if(nw.y<0.9999)objectNormal=normalize(transpose(mat3(modelMatrix))*nw)*sign(dot(objectNormal,transpose(mat3(modelMatrix))*vec3(0.0,1.0,0.0))+1e-4); }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{
#ifdef USE_INSTANCING
  mat4 hM=modelMatrix*instanceMatrix;
#else
  mat4 hM=modelMatrix;
#endif
  vec2 hxz=(hM*vec4(${inst ? 'vec3(0.0)' : 'transformed'},1.0)).xz;
  float hD=htsRelief(hxz); vHtsD=hD; vHtsXZ=(hM*vec4(transformed,1.0)).xz;
  transformed+=inverse(mat3(hM))*vec3(0.0,hD,0.0);
}`);
      const clip = mode === 'clip' ? 'if(vHtsD-htsRelief(vHtsXZ)>0.45)discard;' : '';
      const bank = shade ? 'diffuseColor.rgb*=mix(1.0,0.9,smoothstep(-1.5,-8.0,vHtsD));' : '';
      const nearCut = mode === 'far' ? 'if(uHtsNear.z>0.0&&abs(vHtsXZ.x-uHtsNear.x)<uHtsNear.z&&abs(vHtsXZ.y-uHtsNear.y)<uHtsNear.z)discard;' : '';
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + GLSL_FN + '\nvarying float vHtsD; varying vec2 vHtsXZ;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + clip + nearCut)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + bank);
    };
    mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|hts-terrain-' + mode + (shade ? 's' : '');
    mat.needsUpdate = true;
    return mat;
  }

  /* near ground: a camera-following 16 km grid (50 m cells) that carries the gullies; the old far plane is cut away under it */
  let nearMesh = null;
  /**
   * Clone `mesh.material` onto the near grid and cut that same material out of the far plane.
   * Call again if the ground material object is replaced (cinematic.js swaps Houston's Lambert
   * ground for Standard and disposes the original). The disposed material still holds the far
   * clip, and the grid keeps the old Color, so the 16 km patch z-fights the flat plane and
   * stays daylight-green after dark.
   */
  function bindGround(mesh) {
    const live = mesh && mesh.material;
    if (!live || Array.isArray(live)) return;
    if (nearMesh && patched.has(live) && nearMesh.material && nearMesh.material !== live && nearMesh.material.color === live.color) return;
    const m = live.clone();
    m.color = live.color; /* night/weather tint stays shared — Color.copy() would fork it */
    m.onBeforeCompile = live.onBeforeCompile; /* Material.clone() does not copy this */
    m.polygonOffset = true; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 4;
    patch(m, 'flat', true);
    if (!nearMesh) {
      const g = new THREE.PlaneGeometry(near, near, seg, seg); g.rotateX(-Math.PI / 2);
      nearMesh = new THREE.Mesh(g, m);
      nearMesh.name = 'houston-terrain';
      nearMesh.receiveShadow = true; nearMesh.frustumCulled = false; nearMesh.visible = false;
      nearMesh.matrixAutoUpdate = false;
      scene.add(nearMesh);
    } else {
      const prev = nearMesh.material;
      nearMesh.material = m;
      if (prev && prev !== live && prev !== m) { patched.delete(prev); prev.dispose(); }
    }
    nearMesh.position.y = mesh.position.y;
    if (!patched.has(live)) patch(live, 'far');
  }
  if (groundMesh) bindGround(groundMesh);
  /* keep the near grid's texture coordinates continuous with the 480 km far plane it replaces */
  const farSize = groundMesh ? groundMesh.geometry.parameters.width : 1;
  function fitUv(cx, cz) {
    const p = nearMesh.geometry.attributes.position, uv = nearMesh.geometry.attributes.uv;
    const gx = groundMesh.position.x, gz = groundMesh.position.z;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + cx - gx) / farSize + 0.5, -(p.getZ(i) + cz - gz) / farSize + 0.5);
    uv.needsUpdate = true;
  }
  let lastX = NaN, lastZ = NaN;
  function update(camX, camZ, camDist = 0) {
    if (!nearMesh || !uniforms.uHtsRelOn.value) return;
    /* past ~15 km up the cuts are sub-pixel — drop the 200k-triangle grid and draw the plain plane */
    const on = camDist < 15000;
    nearMesh.visible = on; uniforms.uHtsNear.value.z = on ? near / 2 - step : -1;
    uniforms.uHtsNear.value.w = 1 - THREE.MathUtils.smoothstep(camDist, 8000, 14000);
    if (!on) return;
    const sx = Math.round(camX / step) * step, sz = Math.round(camZ / step) * step;
    if (sx === lastX && sz === lastZ) return;
    lastX = sx; lastZ = sz;
    nearMesh.position.x = sx; nearMesh.position.z = sz; nearMesh.updateMatrix();
    uniforms.uHtsNear.value.x = sx; uniforms.uHtsNear.value.y = sz;
    fitUv(sx, sz);
  }

  /** absolute ground elevation (metres above sea level) from the 400 m grid, bilinear; null outside coverage */
  function elevationAt(x, z) {
    if (!elev) return null;
    const m = elevMeta, fx = (x - m.x0) / m.cell - 0.5, fz = (z - m.z0) / m.cell - 0.5;
    if (fx < 0 || fz < 0 || fx > m.w - 1 || fz > m.h - 1) return null;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = m.w;
    const a = elev[j * W + i], b = elev[j * W + Math.min(i + 1, W - 1)], c = elev[Math.min(j + 1, m.h - 1) * W + i], d = elev[Math.min(j + 1, m.h - 1) * W + Math.min(i + 1, W - 1)];
    return ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v) * m.scale;
  }

  const ready = fetch(base + 'index.json').then((r) => r.json()).then((d) => {
    info = d;
    const R = d.relief;
    uniforms.uHtsRelO.value.set(R.x0, R.z0, 1 / (R.w * R.cell), 1 / (R.h * R.cell));
    const texP = new THREE.TextureLoader().loadAsync(base + 'relief.png').then((t) => {
      t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
      t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
      uniforms.uHtsRel.value = t; uniforms.uHtsRelOn.value = 1;
    });
    const elP = fetch(base + d.elev.file).then((r) => r.arrayBuffer()).then((b) => { elev = new Int16Array(b); elevMeta = d.elev; });
    return Promise.all([texP, elP]).then(() => info);
  }).catch((e) => { console.warn('[HTS] terrain unavailable', e); return null; });

  return { ready, patch, update, elevationAt, uniforms, rebind: bindGround, get mesh() { return nearMesh; } };
}
