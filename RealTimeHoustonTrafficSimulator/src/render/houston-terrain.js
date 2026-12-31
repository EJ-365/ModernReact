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

// Match the 40 m relief raster near the viewer. Spend fewer vertices on
// distant land. 400 m shifts align with both the 40 and 80 m grid.
export function terrainAxis(i){
  const d=Math.abs(i-150);
  return Math.sign(i-150)*(40*Math.min(d,100)+80*Math.max(0,d-100));
}
export function createHoustonTerrain({ scene, groundMesh = null, base = '/data/houston/terrain/', near = 16000, seg = 300, step = 400 }) {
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
      const bank = shade ? 'float cutDepth=max(0.,-vHtsD); diffuseColor.rgb*=mix(vec3(1.),vec3(.89,.96,.82),smoothstep(.6,3.,cutDepth)); diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.78,.76),smoothstep(3.,10.,cutDepth));' : '';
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
  if (groundMesh) {
    const g = new THREE.PlaneGeometry(near, near, seg, seg); g.rotateX(-Math.PI / 2);
    if(seg===300&&near===16000){
      const pos=g.attributes.position;
      for(let j=0;j<=seg;j++)for(let i=0;i<=seg;i++)
        pos.setXYZ(j*(seg+1)+i,terrainAxis(i),0,terrainAxis(j));
    }
    const m = groundMesh.material.clone();
    m.color = groundMesh.material.color; /* night/weather tint stays shared */
    m.onBeforeCompile = groundMesh.material.onBeforeCompile;
    m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 4;
    patch(m, 'flat', true);
    nearMesh = new THREE.Mesh(g, m);
    nearMesh.renderOrder = -3; nearMesh.name = 'houston-terrain'; nearMesh.position.y = groundMesh.position.y;
    nearMesh.receiveShadow = true; nearMesh.frustumCulled = false; nearMesh.visible = false;
    nearMesh.matrixAutoUpdate = false;
    scene.add(nearMesh);
    patch(groundMesh.material, 'far');
  }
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
    nearMesh.visible = on; uniforms.uHtsNear.value.z = on ? near / 2 : -1;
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
    if (!elev || !Number.isFinite(x) || !Number.isFinite(z)) return null;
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
    const elP = fetch(base + d.elev.file).then((r) => r.arrayBuffer()).then((b) => { if(b.byteLength!==d.elev.w*d.elev.h*2)throw Error("Elevation size mismatch"); elev = new Int16Array(b); elevMeta = d.elev; });
    return Promise.all([texP, elP]).then(() => info);
  }).catch((e) => { console.warn('[HTS] terrain unavailable', e); return null; });

  return { ready, patch, update, elevationAt, uniforms, get mesh() { return nearMesh; } };
}
