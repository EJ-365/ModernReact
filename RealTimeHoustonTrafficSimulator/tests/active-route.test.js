import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeTiles,activeRoute} from '../src/active-route.js';
import {moonAt} from '../src/lunar.js';
test('Red Gully Drive to Pearland Town Center continues across tile boundaries',async()=>{
 const read=p=>JSON.parse(readFileSync('public/data/houston/'+p));
 const [x,z]=read('tiles/local/-8_3.json').roads.find(r=>r.n==='Red Gully Drive').p;
 const r=await routeTiles({x,z},{x:(-95.3939+95.3698)*59.9*1609.344+60,z:(29.7604-29.553)*69*1609.344+60},read);
 assert.ok(r.total>28000&&r.total<60000);assert.ok(r.distance<90);
 assert.ok(r.legs.some(l=>!l.side&&!l.joining));
 for(let i=1;i<r.legs.length;i++){
   assert.ok(r.legs[i].remaining<r.legs[i-1].remaining);
   assert.deepEqual(r.legs[i].a.slice(0,3),r.legs[i-1].a.slice(3));
 }
});
test('no artificial freeway or disconnected arrival',()=>{
 const road=(h,a,b)=>({h,p:[a,0,b,0]});
 assert.throws(()=>activeRoute([road('residential',0,50),road('motorway',50,1000),road('residential',1000,1200)],{x:5,z:0},{x:1150,z:0}),/connected/);
});
test('Houston lunar altitude crosses the horizon over the day',()=>{
 const t=Date.UTC(2026,11,22);
 const day=Array.from({length:24},(_,i)=>moonAt(t+i*3600000));
 assert.ok(day.some(p=>p.y>0)&&day.some(p=>p.y<0));
 assert.ok(day.every(p=>Math.abs(Math.hypot(p.x,p.y,p.z)-1)<1e-6));
});
