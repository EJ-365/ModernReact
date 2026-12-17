import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene} from 'three';
import {skyline,streetFlow} from '../src/world/downtown.js';
test('each globe destination ships footprints and named skyline candidates',async()=>{
 const {cities}=JSON.parse(await readFile('src/world/catalog.json'));
 for(const c of cities.filter(c=>!c.full)){
  const p=JSON.parse(await readFile('public/data/cities/'+c.id+'/buildings.json'));
  assert.equal(p.v,2);
  assert.ok(p.buildings.some(b=>b[4]&&b[0]>=12),c.id);
 }
});
test('skyline prioritizes a cluster and keeps distinct names',()=>{
 const buildings=Array.from({length:10},(_,i)=>({cx:1200+i,cz:10,hM:150,name:'Centre'}));
 buildings.push({cx:0,cz:0,hM:300,name:'Mast'});
 const d=skyline(buildings);
 assert.ok(d.view.tx>1199);
 assert.equal(d.sights.length,2);
});
test('street traffic uses one bounded batch and pauses at altitude',()=>{
 for(const mobile of [true,false]){
  const scene=new Scene();
  const roads=Array.from({length:500},(_,i)=>({pts:[i,0,i,160],cls:1,w:19,y:1}));
  const move=streetFlow(scene,roads,{id:'london'},{tx:0,tz:0},mobile);
  move(.02,{position:{x:0,y:100,z:0}},0);
  assert.equal(scene.children.length,1);
  const cars=scene.children[0];
  assert.equal(cars.count,mobile?64:160);
  assert.ok(cars.instanceMatrix.array.every(Number.isFinite));
  move(.02,{position:{x:0,y:9000,z:0}},1);
  assert.equal(cars.visible,false);
 }
});
