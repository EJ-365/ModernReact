import test from 'node:test';
import assert from 'node:assert/strict';
import {ready,status,visibleIds,releaseIds,routeSolver,rainBatch} from '../src/engine/runtime.js';
import {edgeCost,dijkstra,routeIndex} from '../src/route/houston-route.js';
await ready;
test('Rust routes match classic paths with changing traffic, penalties and exclusions',()=>{
 const roads=[];
 for(let i=0;i<700;i++)for(const step of [1,3,17])roads.push({from:i,to:i+step,L:10+step*8,ff:35,cong:(i%17)/20});
 const graph=routeIndex(roads),start={c:roads[0]},goals=new Set([roads[1800],roads[1801]]);
 const primary=dijkstra(start,goals,graph);
 for(const opts of [{},{trafficAware:true},{shared:new Set(primary)},{ban:new Set(primary.slice(1,7))},{ban:goals}]){
   const solve=routeSolver(graph,e=>edgeCost(e,opts),1);
   assert.deepEqual(solve(start,goals),dijkstra(start,goals,graph,opts));
   assert.deepEqual(solve(start,new Set([start.c])),[start.c]);
 }
 const stale=routeSolver(graph,edgeCost,1);
 graph.delete(1);
 const fresh=routeSolver(graph,edgeCost,2);
 assert.equal(stale(start,goals),undefined);assert.equal(fresh(start,goals),null);
});
test('camera scan preserves object IDs across buffer growth and release',()=>{
 const rec=N=>({N,cx:Float32Array.from({length:N},(_,i)=>i),cy:new Float32Array(N),cz:new Float32Array(N),rr:new Float32Array(N).fill(1)});
 const a=rec(1500),b=rec(200000);
 for(const r of [a,b,a]){
  assert.deepEqual([...visibleIds(r,8,0,0,2,40)],[5,6,7,8,9,10,11]);
 }
 releaseIds(b);releaseIds(a);
 a.cx.fill(1000);assert.equal(visibleIds(a,0,0,0,5,40).length,0);releaseIds(a);
 assert.equal(visibleIds(rec(262145),0,0,0,1,1),undefined);
});
test('compiled wind and rain keep splash crossings, active range and finite world positions',()=>{
 const n=6200,a=new Float32Array(n*3).fill(.41),b=new Float32Array(n*6);let hits=0;
 assert.ok(rainBatch(a,b,n,{x:0,z:0},1,.016,1,.2,-.1,30,1,()=>0,()=>hits++));
 assert.equal(hits,n);assert.ok(b.every(Number.isFinite));assert.ok(b[1]<b[4]&&b[3]<b[0]&&b[5]>b[2]);
 assert.equal(rainBatch(a,b,n+1),false);assert.equal(status().failed,0);
});
test('unsupported WebAssembly selects original JS without throwing',async()=>{
 const original=globalThis.WebAssembly;
 try{
 globalThis.WebAssembly=undefined;
 const alt=await import('../src/engine/runtime.js?compat');
 await alt.ready;assert.equal(alt.status().rust,false);assert.equal(alt.rainBatch(),false);assert.equal(alt.routeSolver(new Map()),undefined);
 }finally{globalThis.WebAssembly=original}
});
