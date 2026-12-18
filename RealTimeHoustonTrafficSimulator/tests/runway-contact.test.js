import test from 'node:test';
import assert from 'node:assert/strict';
import {runwayPoint,touchdownFraction,brakingDistance} from '../src/core/runway-contact.js';
test('runway rectangle uses actual width and both ends',()=>{
 const rw={tx:10,tz:5,width:30,hd:0,len:1000};
 assert.ok(runwayPoint({x:25,z:505},rw).on);
 for(const [x,z] of [[26,505],[10,4],[10,1006]])assert.ok(!runwayPoint({x,z},rw).on);
 assert.equal(runwayPoint({x:110,z:5},{...rw,hd:Math.PI/2}).remaining,900);
});
test('contact splits a frame and leaves time for braking',()=>{
 assert.ok(Math.abs(touchdownFraction(1.5,-5,.05)-.02)<1e-9);
 assert.equal(touchdownFraction(4,1,.1),.1);
});
test('integrated braking agrees across frame rates without rolling backward',()=>{
 for(const fps of [10,30,60,144]){
  let v=17,d=0;
  while(v>0){d+=brakingDistance(v,3,1/fps);v=Math.max(0,v-3/fps)}
  assert.ok(Math.abs(d-289/6)<1e-8);
 }
});
