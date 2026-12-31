import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainAxis} from '../src/render/houston-terrain.js';
import {cityLight} from '../src/render/houston-photo.js';
import * as THREE from 'three';
test('ground grid spans 16km, follows raster near center, and keeps edge spacing',()=>{
 assert.equal(terrainAxis(0),-8000);assert.equal(terrainAxis(300),8000);
 for(let i=1;i<=300;i++){
  assert.equal(terrainAxis(i)-terrainAxis(i-1),i>50&&i<=250?40:80);
  assert.equal(terrainAxis(i)+terrainAxis(300-i),0);
 }
});
test('tower lighting uses day uniform without changing the pavement shader',()=>{
 const light=cityLight();
 for(const road of [false,true]){
  const m=new THREE.MeshLambertMaterial();light.finish(m,road);
  const s={...THREE.ShaderLib.lambert,uniforms:{}};
  m.onBeforeCompile(s);
  assert.equal(s.fragmentShader.includes('litGlass'),!road);
  light.update(1,0);assert.equal(s.uniforms.houDay.value,0);
  light.update(0,0);assert.equal(s.uniforms.houDay.value,1);
 }
});
