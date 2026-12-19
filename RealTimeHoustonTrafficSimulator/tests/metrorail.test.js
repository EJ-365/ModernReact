import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createMetro,distanceAt,service} from '../src/render/metro.js';
import feed from '../src/render/metro.json' with {type:'json'};
test('Houston service calendar, exceptions, dwell and schedule bounds',()=>{
 assert.deepEqual([18,19,20,25].map(d=>service(new Date(Date.UTC(2026,11,d)))),[6,4,5,5]);
 const stops=[[0],[500],[1200]],t=[0,60,150];
 assert.equal(distanceAt(stops,t,70),500);
 assert.equal(distanceAt(stops,t,151),null);
 assert.equal(distanceAt(stops,t,150),1200);
 assert.deepEqual([...new Set(Object.values(feed.runs).map(r=>r.line))].sort(),[7,8,9]);
 for(const r of Object.values(feed.runs))for(const list of Object.values(r.times))for(const times of list){
   assert.equal(times.length,r.stops.length);
   assert.ok(times.every((v,i)=>!i||v>times[i-1]));
 }
});
test('downtown trains render in bounded batches and stop drawing at altitude',()=>{
 const m=createMetro(new T.Scene(),(lat,lng)=>({x:(lng+95.3698)*96400+60,z:(29.7604-lat)*111000+60}));
 const cam=new T.Vector3();
 for(const hour of [0,8,12,16,19]){
   m.update(hour,0,1,cam,false,Date.UTC(2026,11,18,18));
   for(const o of m.root.children){
     assert.ok(o.count<=o.instanceMatrix.count);
     assert.ok(o.instanceMatrix.array.every(Number.isFinite));
     if(hour===12)assert.ok(o.count>0);
   }
 }
 cam.y=5000;m.update(12,0,0,cam,false);assert.equal(m.root.visible,false);
});
