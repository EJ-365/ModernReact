import {test} from 'node:test';
import assert from 'node:assert/strict';
import {curbStreet,planCurb,streetIndex,drawCurb} from '../src/render/residential-parking.js';
const road={h:'residential',l:2,w:7.2,p:[0,0,120,0]};
const frontage={x:60,z:3.6,r:Math.PI,driveX:3.8,candidate:true,tone:17};
const tile={roads:[road]};
const index=streetIndex(tile);
test('park parallel on either side facing adjacent traffic, outside travel lane',()=>{
 for(const s of [1,-1]){
  const [car]=planCurb(index,[{...frontage,z:s*3.6,r:s>0?Math.PI:0}]);
  assert.equal(Math.sin(car.r),s);
  assert.ok(Math.abs(car.z)-.96>1.5+1.25);
  assert.ok(Math.abs(car.z)+1.2<3.6+1.85);
  const boxes=[],wheels=[],pads=[];drawCurb(car,boxes,wheels,pads);
  assert.equal(wheels.length,4);assert.equal(pads.length,1);
  assert.ok(boxes.every(b=>b.r===car.r));
 }
});
test('north-south streets use a north-south car',()=>{
 const i=streetIndex({roads:[{...road,p:[0,0,0,120]}]});
 const [car]=planCurb(i,[{...frontage,x:-3.6,z:60,r:Math.PI/2}]);
 assert.equal(Math.cos(car.r),1);
});
test('no freeway, narrow, restricted, bridge or roundabout parking',()=>{
 for(const override of [{h:'motorway'},{w:5},{b:1},{o:1},{j:1},{parking:'no'}])assert.ok(!curbStreet({...road,...override}));
});
test('leave corners, driveways, crossing roads, occupied curbs and trees clear',()=>{
 const test=(i,rows,cb,trees)=>assert.equal(planCurb(i,rows,cb,trees).length,0);
 test(index,[{...frontage,x:4}]);
 test(index,[frontage,{...frontage,x:67,candidate:false}]);
 test(streetIndex({roads:[road,{...road,p:[62,0,62,80]}]}),[frontage]);
 test(index,[frontage],()=>true);
 test(index,[frontage],undefined,[{x:64,z:5}]);
 assert.equal(planCurb(index,[frontage,frontage]).length,1);
 assert.equal(streetIndex(tile),index);
});
