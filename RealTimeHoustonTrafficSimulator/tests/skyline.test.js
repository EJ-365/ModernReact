import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {loadOsmCity} from '../src/render/osm-city.js';
import {cityLight} from '../src/render/houston-photo.js';
const pack=JSON.parse(readFileSync(new URL('../public/data/cities/houston/buildings.json',import.meta.url)));
const towers=pack.buildings.filter(b=>b[0]>=45);
async function renderPack(buildings){
  const {fetch,document}=globalThis;
  globalThis.fetch=async()=>Response.json({...pack,buildings});
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},createLinearGradient(){return {addColorStop(){}}}})})};
  try {
    return await loadOsmCity({cityId:'houston',geoToWorld:(a,b)=>({x:(b-pack.origin[1])*96400,z:(pack.origin[0]-a)*111000}),parent:new THREE.Group(),unitsPerMetre:1,hScale:1});
  } finally {globalThis.fetch=fetch;globalThis.document=document}
}
test('Chase Tower has one facade per edge and no secondary vertical surfaces',async()=>{
  const chase=towers.find(b=>b[4]==='JPMorgan Chase Tower');
  const city=await renderPack([chase]);
  assert.equal(city.count,1);
  const glass=city.chunks.find(m=>m.userData.cls==='glass').geometry;
  assert.equal(glass.index.count,6*chase[5].length/2);
  assert.ok(glass.attributes.towerTrim.array.some(x=>x<0));
  for(const m of city.chunks.filter(m=>m.userData.cls==='roof')){
    const a=m.geometry.attributes.position;
    for(let i=0;i<a.count;i++)assert.equal(a.getY(i),chase[0]);
  }
});
test('Houston high rises share filtered day and night detail and reflection pass',async()=>{
  const city=await renderPack(towers);
  assert.ok(city.count>=200);
  const glass=city.facadeMats[0];
  for(const m of city.chunks.filter(m=>m.material===glass)){
    const a=m.geometry.attributes;
    assert.equal(a.towerTrim.count,a.position.count);
    assert.ok(a.towerTrim.array.every(Number.isFinite));
  }
  cityLight().finish(glass);
  const shader={...THREE.ShaderLib.lambert,uniforms:{}};
  glass.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vTowerTrim=towerTrim/);
  for(const pattern of [/fwidth\(coord\)/,/totalEmissiveRadiance\*=/,/skyVariation/])assert.match(shader.fragmentShader,pattern);
  assert.doesNotMatch(shader.fragmentShader,/glintH/);
});
