import test from 'node:test';
import assert from 'node:assert/strict';
import {hourlyRate,rainLabel,rainLevel,rainPreviews} from '../src/core/rain-rate.js';
import {rainIntensityAt} from '../src/weather-zones.js';
test('equivalent interval totals produce the same visible rain',()=>{
 assert.equal(hourlyRate(.05,900),hourlyRate(.2,3600));
 assert.equal(hourlyRate(.1,1800),.2);
 assert.equal(hourlyRate(null),null);
 assert.equal(rainLevel(.1,71,.22),0);
 assert.equal(rainLevel(0,0,0),0);
 assert.equal(rainLevel(null,63,.68),.68);
});
test('increasing local rates produce more rain without double-counting zone precipitation',()=>{
 let last=0;
 for(const rate of [.005,.03,.1,.2,.35,.5,.9]){
   const level=rainLevel(rate,61,.42);
   assert.ok(level>=last&&level<=1);
   last=level;
   assert.equal(rainIntensityAt([{x:0,z:0,r:400,wx:{rainAmt:level,precip:rate}}],0,0),level);
 }
 assert.equal(rainLabel(rainLevel(.01,65,.95)),'Heavy rain');
 assert.deepEqual(Object.values(rainPreviews).map(([level])=>rainLabel(level)),['Drizzle','Light rain','Moderate rain','Heavy rain','Downpour']);
});
