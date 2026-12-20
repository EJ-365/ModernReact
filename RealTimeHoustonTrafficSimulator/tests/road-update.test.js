import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planSpeedSigns} from '../src/render/houston-signs.js';
import {pavement} from '../src/render/sign-clearance.js';
import {postedMph,alignRoads} from '../src/render/road-alignment.js';
import {frame,frameJS} from '../src/render/houston-roads.js';
import {roadMph} from '../src/render/houston-traffic.js';
import {ready,follow,status} from '../src/engine/runtime.js';
await ready;
const roads=JSON.parse(readFileSync('public/data/houston/roads-major.json')).roads;
test('Texas inventory matches speed used by vehicles and sign sites clear all major roads',()=>{
 const ids=new Map(roads.map(r=>[r.id,r]));
 const edits=alignRoads(roads);
 const blocked=pavement(roads),signs=planSpeedSigns(roads,1400,blocked);
 assert.ok(signs.length>1000&&edits>0);
 for(const s of signs){
   const r=ids.get(s.id);
   assert.equal(+s.mph,roadMph(r));
   assert.equal(+s.mph,postedMph(r));
   const off=s.w/2+s.edge;
   assert.ok(!blocked(s.x-off*s.uz,s.z+off*s.ux));
   assert.ok(!r.j&&!r.b&&!r.y&&!r.h.endsWith('_link'));
 }
 console.log('Sites',signs.length,'I-45',signs.filter(s=>s.ref==='I 45').length,'adjustments',edits);
});
test('two directions get their own right shoulder and unknown roads have no invented signs',()=>{
 const r={h:'primary',w:10,p:[0,0,500,0],mph:35};
 const signs=planSpeedSigns([r]);
 assert.deepEqual(signs.map(s=>s.ux),[1,-1]);
 assert.equal(planSpeedSigns([{...r,o:1}]).length,1);
 assert.equal(planSpeedSigns([{...r,mph:0}]).length,0);
 assert.equal(planSpeedSigns([{...r,j:1}]).length,0);
});
test('protect shared junctions, curves, ramps and endpoints',()=>{
 const line={h:'primary',p:[0,0,10,.2,20,0,30,4]};
 const ramp={h:'motorway_link',p:[0,30,10,30.1,20,30]};
 const cross={h:'primary',p:[10,.2,10,20]};
 assert.equal(alignRoads([line,ramp,cross]),0);
 assert.equal(alignRoads([line]),1);
 assert.deepEqual(line.p,[0,0,10,0,20,0,30,4]);
});
test('Rust road geometry stays within a millimeter of the JS reference',()=>{
 for(const r of roads){
   if(r.p.length<16)continue;
   const a=frame(r.p,null),b=frameJS(r.p,null);
   for(const k of ['nx','nz','m','cum'])for(let i=0;i<a.n;i++)assert.ok(Math.abs(a[k][i]-b[k][i])<.001);
 }
 assert.ok(status().roadFrames>250);
});
test('Rust acceleration matches tour, motorbike, Houston and standard drivers',()=>{
 for(const mode of [0,1,2])for(const a of mode===2?[2.2,3.4]:[2])for(const v of [0,1,4,16,32])for(const gap of [-1,1,9,45,180])for(const lv of [0,15,30]){
   const b=mode===2?3.2:2.8,g=Math.max(mode===2?.5:.1,gap),t=mode===2?1.3:1.05,s=mode===2?3:1.8;
   const ss=s+Math.max(0,v*t+v*(v-lv)/(2*Math.sqrt(a*b)));
   let value=a*(1-Math.pow(v/27,4)-(ss/g)**2);
   if(mode===1&&lv===0&&v>1)value=Math.min(value,-v*v/(2*Math.max(.5,g-1.8)));
   assert.ok(Math.abs(follow(v,27,gap,lv,t,s,a,mode)-Math.max(mode===2?-7:-9,value))<1e-10);
 }
});
