import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createHoustonTerrain } from '../src/render/houston-terrain.js';

const origWarn = console.warn;
console.warn = (...args) => {
  if (String(args[0]).includes('[HTS] terrain unavailable')) return;
  origWarn(...args);
};
after(() => { console.warn = origWarn; });

function makeGround() {
  const scene = new THREE.Scene();
  const mat = new THREE.MeshLambertMaterial({
    color: 0xb4c890,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 4,
  });
  /* same shape as the Houston ground shader: keep the chunk includes, then add a varying */
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHw=(modelMatrix*vec4(transformed,1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHw;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vec3(1.0);');
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(480000, 480000), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.6;
  scene.add(ground);
  const terr = createHoustonTerrain({ scene, groundMesh: ground, near: 64, seg: 1, step: 10 });
  return { scene, ground, terr };
}

/** What cinematic.js does to the Houston ground before the first frame. */
function swapLikeCinematic(ground) {
  const old = ground.material;
  const live = new THREE.MeshStandardMaterial({
    map: old.map,
    color: old.color.clone(),
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 4,
  });
  ground.material = live;
  old.dispose();
  return live;
}

function expand(mat) {
  const lib = mat.isMeshStandardMaterial ? THREE.ShaderLib.standard : THREE.ShaderLib.lambert;
  const sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  mat.onBeforeCompile(sh);
  return sh;
}

const FAR_DISCARD = 'if(uHtsNear.z>0.0&&abs(vHtsXZ.x-uHtsNear.x)<uHtsNear.z&&abs(vHtsXZ.y-uHtsNear.y)<uHtsNear.z)discard;';

test('terrain stays on the ground material cinematic leaves in place', () => {
  const { ground, terr } = makeGround();
  const lambertGrid = terr.mesh.material;
  assert.equal(lambertGrid.color, ground.material.color);

  const live = swapLikeCinematic(ground);
  const env = new THREE.Texture();
  live.envMap = env;
  /* the swap forks the tint and drops the far-plane clip */
  assert.notEqual(terr.mesh.material.color, live.color);
  assert.equal(live.customProgramCacheKey().includes('|hts-terrain-far'), false);

  terr.rebind(ground);

  assert.equal(ground.material, live);
  assert.equal(terr.mesh.material.color, live.color);
  assert.notEqual(terr.mesh.material, lambertGrid);
  assert.equal(terr.mesh.material.isMeshStandardMaterial, true);
  assert.equal(terr.mesh.material.envMap, env);
  assert.match(live.customProgramCacheKey(), /\|hts-terrain-far$/);
  assert.match(terr.mesh.material.customProgramCacheKey(), /\|hts-terrain-flats$/);

  /* night/weather writes this Color in place; the grid has to see the same object */
  live.color.copy(new THREE.Color(0xb4c890)).lerp(new THREE.Color(0x10141c), 0.94);
  assert.equal(terr.mesh.material.color.getHex(), live.color.getHex());
  assert.notEqual(live.color.getHex(), 0xb4c890);

  const far = expand(live);
  const near = expand(terr.mesh.material);
  assert.ok(far.fragmentShader.includes(FAR_DISCARD));
  assert.equal(near.fragmentShader.includes(FAR_DISCARD), false);
  assert.ok(near.vertexShader.includes('#include <begin_vertex>'));
  assert.ok(near.vertexShader.includes('float hD=htsRelief(hxz)'));
  assert.ok(near.vertexShader.indexOf('#include <begin_vertex>') < near.vertexShader.indexOf('float hD=htsRelief(hxz)'));
  assert.ok(far.vertexShader.includes('#include <begin_vertex>'));
  assert.ok(far.fragmentShader.includes('#include <clipping_planes_fragment>'));

  const again = terr.mesh.material;
  terr.rebind(ground);
  assert.equal(terr.mesh.material, again);
  assert.equal(ground.material, live);
});

test('peek path keeps the land-cover shader and the far clip on the original ground', () => {
  const { ground, terr } = makeGround();
  const near = expand(terr.mesh.material);
  const far = expand(ground.material);
  assert.ok(near.vertexShader.includes('varying vec2 vHw;'));
  assert.ok(near.vertexShader.includes('float hD=htsRelief(hxz)'));
  const begin = near.vertexShader.indexOf('#include <begin_vertex>');
  const relief = near.vertexShader.indexOf('float hD=htsRelief(hxz)');
  const hw = near.vertexShader.indexOf('vHw=(modelMatrix');
  assert.ok(begin >= 0 && begin < relief && relief < hw);
  assert.ok(far.fragmentShader.includes(FAR_DISCARD));
  assert.equal(near.fragmentShader.includes(FAR_DISCARD), false);
  assert.ok(near.fragmentShader.includes('diffuseColor.rgb *= vec3(1.0)'));
  const gridMat = terr.mesh.material;
  terr.rebind(ground);
  assert.equal(terr.mesh.material, gridMat);
  assert.equal(terr.mesh.material.color, ground.material.color);
  assert.equal(terr.mesh.material.isMeshLambertMaterial, true);
});

test('app boot rebinds terrain after cinematic replaces the ground material', () => {
  const src = fs.readFileSync(new URL('../src/app-main.js', import.meta.url), 'utf8');
  const cine = src.indexOf('createCinematic(');
  const rebind = src.indexOf('HTS_TERR.rebind(');
  assert.ok(cine > 0 && rebind > cine);
});
