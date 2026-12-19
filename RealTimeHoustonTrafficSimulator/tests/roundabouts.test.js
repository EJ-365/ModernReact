import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHoustonTraffic} from '../src/render/houston-traffic.js';
import {circleFull,circleArcs,circulatingTraffic,tourYieldGap} from '../src/render/roundabouts.js';
import {roadPaint} from '../src/render/road-paint.js';
import {droneFrame} from '../src/core/tour-steering.js';
function way(r){
 const pts=r.p,n=pts.length/2,nx=[],nz=[],m=[],cum=[0];
 for(let i=0;i<n;i++){
  const j=i*2,k=Math.min(j+2,pts.length-2),l=Math.max(j-2,0);
  const x=pts[k]-pts[l],z=pts[k+1]-pts[l+1],d=Math.hypot(x,z);
  nx.push(-z/d);nz.push(x/d);m.push(1);
  if(j)cum.push(cum.at(-1)+Math.hypot(pts[j]-pts[l],pts[j+1]-pts[l+1]));
 }
 return {r,f:{pts,n,nx,nz,m,cum},cy:.12};
}
const roads=JSON.parse(readFileSync('public/data/houston/tiles/minor/-6_5.json')).roads;
const ring=roads.find(r=>r.j&&r.p[0]===-21318.8);
test('Commonwealth Boulevard circle retains its junctions and a single lane',()=>{
 const arcs=circleArcs(ring);
 assert.ok(arcs.length>=3);
 assert.deepEqual(roadPaint(ring),[1.95,1,5]);
 for(const a of arcs)assert.ok(a.p.every(Number.isFinite));
 for(let i=0;i<ring.p.length;i+=2)assert.ok(arcs.some(a=>a.p.some((x,j)=>!(j%2)&&x===ring.p[i]&&a.p[j+1]===ring.p[i+1])));
});
test('Sugar Land queue enters, circulates and exits on actual map geometry',()=>{
 const arcs=circleArcs(ring),net=arcs.map(way);
 const keys=arcs.map(a=>a.p.slice(0,2).join(','));
 for(const r of roads)if(!r.j&&[r.p.slice(0,2),r.p.slice(-2)].some(p=>keys.includes(p.join(','))))net.push(way(r));
 let seed=17;
 const T=createHoustonTraffic({net,rand:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),budget:120,env:{cong:()=>({cong:0}),headway:()=>2},mkCar:()=>({len:5})});
 const tick=()=>T.tick(.05,ring.p[0],ring.p[1],100);
 tick();
 const circles=T.carriageways.filter(c=>c.circle);
 assert.ok(circles.every(c=>c.next.some(n=>n.c.circle)&&c.lanes[0].length===0));
 const entry=T.carriageways.find(c=>!c.circle&&c.next.some(n=>n.c.circle));
 const exit=T.carriageways.find(c=>!c.circle&&c.prev.some(n=>n.circle));
 assert.ok(entry&&exit);
 const cars=new Set(),exited=new Set();
 for(let i=0;i<2400;i++){
  tick();
  for(const c of circles)for(const car of c.lanes[0])cars.add(car);
  for(const lane of exit.lanes)for(const car of lane)if(cars.has(car))exited.add(car);
 }
 assert.ok(exited.size>=3,'completed exits '+exited.size+' of '+cars.size);
 // Clear the downstream test boundary, then check that the remaining cars
 // can leave without respawning or removing any car inside the circle.
 const pending=new Set([...cars].filter(c=>!exited.has(c)));
 for(let i=0;i<2400&&pending.size;i++){
  for(const lane of exit.lanes)lane.length=0;
  tick();
  for(const lane of exit.lanes)for(const car of lane)pending.delete(car);
 }
 assert.equal(pending.size,0);
});
test('approach yields to circulating vehicles then releases',()=>{
 const lane=[{u:20,len:5,v:5,_px:0,_pz:-8,_fx:0,_fz:1}];
 const prev={circle:true,active:true,L:30,lanes:[lane],y0:.3};
 const path=[{s:0},{s:22,circle:true,x:0,z:0,y:.3}];
 assert.ok(circulatingTraffic({prev:[prev]}));
 assert.equal(tourYieldGap({nearby:()=>[prev]},path,0,10),8);
 lane.pop();assert.equal(circulatingTraffic({prev:[prev]}),false);
});
test('cinematic orbit rises above the surrounding blocks and returns smoothly',()=>{
 const a=droneFrame(0,false,true,5,0,{}),b=droneFrame(30,false,true,5,0,{}),c=droneFrame(60,false,true,5,0,{});
 assert.ok(b.y>=49&&b.z>50&&a.z<0);assert.ok(Math.hypot(a.x-c.x,a.z-c.z)<1e-6);
});
test('blocked exits pause new arrivals and reopen after the queue clears',()=>{
 const exit={active:true,lanes:[[{u:3,v:0}]]};
 const r={circle:true,active:true,lanes:[[]],L:60,nl:1};
 r.next=[{c:r},{c:exit}];
 assert.equal(circleFull(r),true);
 exit.lanes[0].pop();assert.equal(circleFull(r),false);
 r.lanes[0]=Array(6).fill({len:5});assert.equal(circleFull(r),true);
});
