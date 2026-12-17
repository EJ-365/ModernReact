import test from 'node:test';
import assert from 'node:assert/strict';
import {tourHeading,laneMotion,laneHeading,carDroneShot} from '../src/core/tour-steering.js';
test('slow lane moves stay below six degrees, stop at rest, and settle',()=>{
 for(const fps of [10,30,60,120]){
  let x=0,y=0;
  for(let i=0;i<fps*12;i++){
   const speed=i<fps*2?1.01:20;
   const next=laneMotion(x,3.6,speed,1.2,1/fps);
   y=laneHeading(y,next-x,speed,1/fps);x=next;
   assert.ok(Math.abs(y)<Math.PI/30);
  }
  assert.equal(x,3.6);assert.ok(Math.abs(y)<.0001);
  assert.equal(laneMotion(2,0,0,1,1/fps),2);
 }
});
test('straight route remains stable across duplicate and reversed short segments',()=>{
 const path=[0,10,10,9.8,25].map((z,i)=>({z,x:0,s:[0,10,10,10.2,25.4][i]}));
 for(let i=0;i<4;i++)assert.equal(tourHeading(path,i,path[i].s,24,0,.08),0);
 assert.equal(tourHeading(path,2,10,0,1,.1),1);
});
test('angle wrap and right-angle bends take the short turn without snapping',()=>{
 const path=[{x:0,z:10,s:0},{x:0,z:0,s:10},{x:30,z:0,s:40}];
 let h=-Math.PI+.01;
 for(let i=0;i<300;i++){
  const next=tourHeading(path,i<60?0:1,i/6,10,h,1/60);
  assert.ok(Math.abs(next-h)<.023);h=next;
 }
 assert.ok(Math.abs(Math.sin(h)-1)<1e-5);
 assert.deepEqual(carDroneShot.slice(3,5),[0,0]);
});

import {followLane,droneFrame} from '../src/core/tour-steering.js';
test('tour position stays on the same lane when median reference jumps',()=>{
 const points=[0,100,100,200].map((z,i)=>({x:i<2?-3.6:0,z,nodeX:0,nodeZ:z,lx:1,lz:0,ln:i<2?3:2,lw:3.6}));
 const route=followLane(points);
 assert.deepEqual(route.map(p=>p.s),[0,100,200]);
 assert.ok(route.every(p=>Math.abs(p.x-3.6)<1e-6));
 assert.equal(points[0].x,-3.6);
});
test('moving and steady drone modes for cars and aircraft',()=>{
 for(const car of [true,false]){
  const a=droneFrame(0,false,car,35,0,{});
  const b=droneFrame(9,false,car,35,0,{});
  assert.ok(Math.abs(a.x-b.x)>3);
  assert.deepEqual(droneFrame(0,true,car,35,0,{}),droneFrame(90,true,car,35,0,{}));
  for(let i=1;i<7200;i++){
    const c=droneFrame(i/60,false,car,35,0,{});
    assert.ok(Math.hypot(c.x-a.x,c.z-a.z)<.2);
    Object.assign(a,c);
  }
 }
});
