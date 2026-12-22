import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {railRoute,railClock} from '../src/render/rail-motion.js';
import {distanceAt} from '../src/render/metro.js';
import feed from '../src/render/metro.json' with {type:'json'};
import {ready,status} from '../src/engine/runtime.js';
import {driverSeat,dashboardStreets} from '../src/driver.js';
import {medianRows} from '../src/render/road-details.js';
await ready;
test('METRO schedules stay monotonic and downtown departures ease out below the cap',()=>{
 let n=0;
 for(const route of Object.values(feed.runs)){
  const r=railRoute(route,(lat,lon)=>({x:(lon+95.3698)*96400,z:(29.7604-lat)*111045}));
  for(const day of Object.values(r.times))for(const times of day)for(let i=1;i<times.length;i++){
   const a=times[i-1],b=times[i];
   assert.ok(b>a);
   const d=distanceAt(r.stops,times,b);
   assert.ok(Math.abs(d-r.stops[i][0])<.001);
   if(/downtown|central st|bell stn|theater district|convention district/i.test(r.stops[i][1])){
    const t=(a+b)/2;
    assert.ok(distanceAt(r.stops,times,t+1)-distanceAt(r.stops,times,t)<=8.501);n++;
   }
  }
 }
 console.log('Downtown speed checks',n,'Rust frames',status().roadFrames);
 assert.ok(n>100);
});
test('accelerated preview moves trains at 1x and handles explicit seeks',()=>{
 const clock=railClock();
 assert.equal(clock(100,0,0),100);
 assert.equal(clock(160,0,1000),101);
 assert.equal(clock(40000,0,1100),40000);
});
test('driver sits in cabin, toggles off and has finite joint matrices',()=>{
 const cabin=new T.Group(),wheel=new T.Group(),tint={opacity:.66};wheel.position.set(.38,1.05,.5);
 const seat=driverSeat(cabin,wheel,tint);
 seat(true,.35,.9);cabin.updateMatrixWorld();
 cabin.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
 seat(false,0,0);assert.equal(cabin.children[0].visible,false);assert.equal(tint.opacity,.66);
 assert.equal(dashboardStreets({nearby:()=>[{f:{pts:[0,0,0,105]}}]},{x:0,z:0},0,0),'M50 68L50 8');
});
test('median planting requires matched divided roads and open land',()=>{
 const a={r:'TX 6',h:'primary',w:10,o:1,p:[0,0,120,0]},b={...a,p:[120,-24,0,-24]};
 let n=0;
 medianRows([a,b],(x,z)=>{assert.equal(z,-12);n++});assert.ok(n>0);
 medianRows([a,{...b,b:1}],()=>assert.fail('bridge'));
 medianRows([a,{...b,p:[120,-12,0,-12]}],()=>assert.fail('narrow'));
});
import {freightAt} from '../src/render/freight.js';
import {joinDecks} from '../src/render/road-alignment.js';
test('freight is absent outside an explicit dated passage',()=>{
 const at=Date.UTC(2020,1,1),project=(lat,lon)=>({x:lon*96000,z:lat*111000});
 const m=[{source:'https://example.org/fixture',samples:[[new Date(at).toISOString(),29.6,-95.61],[new Date(at+60000).toISOString(),29.6,-95.6]]}];
 assert.equal(freightAt([],at,project),null);
 assert.equal(freightAt(m,at-1,project),null);
 assert.equal(freightAt(m,at+60001,project),null);
 assert.ok(Math.abs(freightAt(m,at+30000,project).d-480)<.01);
});
test('bridge and ramp joints align in both directions without altering a fork',()=>{
 const a={o:1,h:'motorway_link',p:[0,0,10,0]},b={...a,p:[10,0,20,3]};
 assert.equal(joinDecks([[b,a]]),1);assert.equal(a.endJoin,b.startJoin);
 assert.equal(joinDecks([[a,b,a]]),0);
});
import {pedestrian} from '../src/people.js';
test('walk keeps the planted sole on the ground and torso travel under 23 mm',()=>{
 for(const id of [1,2]){
   const w=pedestrian(id);
   let lo=2,hi=0;
   for(let i=0;i<120;i++){
     const t=Math.PI*2*i/120;
     w.animate(t,1,t,0);w.root.updateMatrixWorld();
     hi=Math.max(hi,w.hips.position.y);lo=Math.min(lo,w.hips.position.y);
     const leg=w.limbs.find(l=>l.s===(i<60?1:-1));
     const ground=Math.min(...[-.081,.185].map(z=>leg.foot.localToWorld(new T.Vector3(0,-.076,z)).y));
     assert.ok(Math.abs(ground)<.003,String(ground));
     const ankle=leg.foot.getWorldPosition(new T.Vector3());
     assert.ok(Math.abs(ankle.z/w.height-(.31-.62*(i%60)/60))<.002);
   }
   assert.ok(hi-lo<.023);
 }
});
