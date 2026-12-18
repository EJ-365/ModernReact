import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {curbPath} from '../src/route/houston-parking.js';
import {clearBay} from '../src/render/parking.js';
import {fieldSpots,fieldCandidates} from '../src/route/airport-parking.js';
test('curb approach ends outside the driving lane and avoids blocked spots',()=>{
 const path=[0,90].map(x=>({x,z:0,s:x,lw:3.5,y:.28,h:'residential'}));
 const p=curbPath(path,x=>x>76);
 assert.ok(p.at(-1).x<=76&&p.at(-1).z>3.4);
 assert.ok(p.every((a,i)=>!i||a.s>p[i-1].s));
 assert.equal(curbPath(path,()=>true),path);
 assert.equal(curbPath(path.map(p=>({...p,h:'motorway'}))).length,2);
});
test('reject cars whose nose or tail crosses the road',()=>{
 const bay={x:5,z:2,y:.25,r:Math.PI/2};
 assert.equal(clearBay(bay,x=>x>7),false);
 assert.equal(clearBay(bay,x=>x<3),false);
 assert.ok(clearBay(bay,()=>false));
});
test('IAH and Hobby use their own vacant stands, Sugar Land has an apron',()=>{
 const d=JSON.parse(readFileSync('public/data/houston/airports.json'));
 const spots=fieldSpots(d,[]);
 for(const code of ['IAH','HOU','SGR']){
  const first=fieldCandidates(spots,...d.aerodromes.find(a=>a.iata===code).r.slice(0,2),code,true)[0][1];
  assert.equal(first.field.iata,code);
  if(code!=='SGR')assert.ok(first.stand);
  assert.ok(!fieldSpots(d,[[first.x,first.z]]).some(p=>p.x===first.x&&p.z===first.z));
 }
});
import {photoAction} from '../src/core/photo-keys.js';
test('photo mode only uses comma and period with or without Shift',()=>{
 for(const key of ['<','>',',','.']){
  const e={key,shiftKey:'<>'.includes(key)};
  assert.equal(photoAction(e,true),'<,'.includes(key)?'prev':'next');
  assert.equal(photoAction(e,false),undefined);
  for(const flag of ['repeat','ctrlKey','metaKey','altKey','isComposing','defaultPrevented']){
   assert.equal(photoAction({...e,[flag]:true},true),undefined);
  }
  assert.equal(photoAction({...e,target:{closest:()=>true}},true),undefined);
 }
 for(const key of ['ArrowLeft','ArrowRight','P','Escape','w'])assert.equal(photoAction({key},true),undefined);
});
