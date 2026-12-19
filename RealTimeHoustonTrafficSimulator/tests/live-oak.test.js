import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {liveOak} from '../src/render/live-oak.js';
import {createHoustonSeasons} from '../src/render/houston-seasons.js';
import {createMyHouse} from '../src/render/my-house.js';

test('shared near and far oak crowns cover overhead views with bounded geometry',()=>{
 const oak=liveOak();
 assert.equal(oak,liveOak());
 for(const [geo,budget] of [[oak.geo,40],[oak.far,6]]){
   assert.ok(geo.index.count/3<=budget);
   const {position,uv,normal,aEver}=geo.attributes;
   for(const attr of [position,uv,normal,aEver]){
     assert.equal(attr.count,position.count);
     assert.ok(attr.array.every(Number.isFinite));
   }
   const tree=new T.Mesh(geo,oak.mat);
   const hits=new T.Raycaster(new T.Vector3(.12,8,.15),new T.Vector3(0,-1,0)).intersectObject(tree);
   assert.ok(hits.length&&hits[0].point.y>1.8);
 }
});
test('oak and pine shaders share the same seasonal uniforms',()=>{
 const mats=[new T.MeshLambertMaterial(),liveOak().mat.clone()];
 const seasons=createHoustonSeasons({crownMat:mats});
 seasons.dispose();
 const shaders=mats.map(m=>{
   const sh={...T.ShaderLib.lambert,uniforms:{}};
   m.onBeforeCompile(sh);
   assert.ok(sh.vertexShader.includes('attribute float aEver'));
   return sh;
 });
 seasons.setMode('fall');
 assert.equal(shaders[0].uniforms.uFall,shaders[1].uniforms.uFall);
 assert.ok(shaders[0].uniforms.uFall.value>0);
});
test('front yard uses the detailed oak crown',()=>{
 const home=createMyHouse({parent:new T.Group(),x:0,z:0});
 assert.ok(home.group.children.some(o=>o.geometry===liveOak().geo));
});
