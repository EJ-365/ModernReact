import test from 'node:test';
import assert from 'node:assert/strict';
import {routeQueue,matchingFlight} from '../src/feeds/route-queue.js';
test('keep different airlines with the same digits separate',()=>{
 assert.equal(matchingFlight({cs:'UAL591'},{cs:'EJA591'}),false);
 assert.equal(matchingFlight({cs:'UAL591',csIata:'UA591'},{cs:'UA 591'}),true);
});
test('rotate all 64 aircraft, prioritize a click and deduplicate',async()=>{
 const seen=[],list=Array.from({length:64},(_,i)=>({cs:'EJA'+i}));
 let done;
 const finished=new Promise(resolve=>done=resolve);
 const add=routeQueue(f=>{seen.push(f);if(seen.length===64)done()},()=>true,1);
 for(const f of list){add(f);add(f)}
 add(list[50],true);
 await finished;
 assert.equal(seen[0],list[50]);assert.equal(new Set(seen).size,64);
});
