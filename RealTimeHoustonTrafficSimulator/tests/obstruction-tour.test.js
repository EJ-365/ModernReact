import {signal} from '../src/render/indicators.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {stalledQueue,passTarget} from '../src/render/obstructions.js';
import {laneHeading,laneMotion,tourHeading} from '../src/core/tour-steering.js';
const src=fs.readFileSync('src/tour.js','utf8');
function take(a,b){return src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))}
const step=new Function('laneSignal','S','getTraffic','stalledQueue','passTarget','laneMotion','laneHeading','tourHeading',`
const o={},houstonTour=()=>true,curveLimit=()=>20,cruiseMps=()=>16,tourYieldGap=()=>Infinity,horn=()=>{},rollTour=()=>{},roadTitle=()=>'Street',fixFinalLeg=()=>{};
`+take('  function sampleAt(','  /* sharpest')+take('  function leaderAhead(','  function cruiseMps(')+take('  function laneClear(','  /* car horn:')+take('  function laneStep(','  const isFwy')+take('  function detour(','  function stepCar(')+take('  function stepCar(','  /* time to go along')+';return stepCar;');
import test from 'node:test';
for(const scenario of ['disabled','red','queue','busy','block','freeway','freewayLong','freewayBusy','freewayRed','moving'])test('tour obstruction '+scenario,()=>{
const S={kind:'car',phase:'drive',mode:'tour',p:new T.Vector3(),hd:Math.PI/2,s:0,v:0,odo:0,remain:600,route:[0,600].map(x=>({x,z:0,y:0,s:x,lx:0,lz:1,ln:2,lw:3.5,ff:45,h:'primary'})),yawRate:0,obj:new T.Group()};
const c={active:true,x0:0,x1:600,z0:-12,z1:12,lanes:[[],[]]};
const stalled={c,stopTime:10,v:0,_px:8,_py:0,_pz:0,_fx:1,_fz:0,len:4.7,u:8};
if(scenario==='block')c.obstacles=[{x:12,y:0,z:0,fx:1,fz:0,radius:6,c}];else c.lanes[0].push(stalled);
if(scenario==='queue')c.lanes[0].push({...stalled,u:15,_px:15});
if(scenario==='busy')c.lanes[1].push({...stalled,u:-6,_px:-6,_pz:-3.5,v:12});
if(scenario.startsWith('freeway')||scenario==='moving'){
 c.h='motorway';c.L=600;
 for(let n=1;n<=(scenario==="freewayLong"?43:6);n++)c.lanes[0].push({...stalled,u:8+7*n,_px:8+7*n});
 if(scenario==='freewayBusy')c.lanes[1].push({...stalled,u:-9,_px:-9,_pz:-3.5,v:15});
 if(scenario==='freewayRed')c.lanes[0].at(-1).approach=true;
 if(scenario==='moving')c.lanes[0].at(-1).v=3;
}
const traffic={active:new Set([c])};
if(scenario==='red')traffic.signalsNear=(x,z,r,cb)=>cb(4,0,0,0,1,1,0,'r',4);
const tick=step(signal,S,()=>traffic,stalledQueue,passTarget,laneMotion,laneHeading,tourHeading);
for(let i=0;i<400;i++)tick(.04);

if(['disabled','block','freeway','freewayLong'].includes(scenario))assert.ok(S.p.x>20);else assert.ok(S.p.x<4);
});

test('I-45 south near NASA approach: pass seven stopped cars on the mapped five-lane deck',()=>{
 const road=JSON.parse(fs.readFileSync('public/data/houston/roads-major.json')).roads.find(r=>r.id===909896406);
 const j=road.p.indexOf(22137.1),[ax,az,bx,bz]=road.p.slice(j,j+4);
 const L=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/L,uz=(bz-az)/L,lw=(road.w-1.2)/road.l;
 const pos=(s,l=0)=>({x:ax+s*ux-uz*((road.l-1-2*l)*lw/2),z:az+s*uz+ux*((road.l-1-2*l)*lw/2)});
 const start=pos(0),S={kind:'car',phase:'drive',mode:'tour',p:new T.Vector3(start.x,0,start.z),hd:Math.atan2(ux,uz),s:0,v:0,odo:0,remain:L,route:[0,L].map(s=>({...pos(s),y:0,s,lx:-uz,lz:ux,ln:road.l,lw,ff:65,h:road.h})),yawRate:0,obj:new T.Group()};
 const c={L,h:road.h,active:true,x0:ax-30,x1:bx+30,z0:az-30,z1:bz+30,lanes:Array.from({length:road.l},()=>[])};
 for(let i=0;i<7;i++){
   const u=8+i*7,p=pos(u);
   c.lanes[0].push({u,c,stopTime:12,v:0,_px:p.x,_py:0,_pz:p.z,_fx:ux,_fz:uz,len:4.7});
 }
 const traffic={active:new Set([c])},tick=step(signal,S,()=>traffic,stalledQueue,passTarget,laneMotion,laneHeading,tourHeading);
 for(let i=0;i<450&&S.s<72;i++){
  tick(.04);
  if(S.s>6&&S.s<55)assert.ok(Math.abs((S.p.x-start.x)*uz-(S.p.z-start.z)*ux)>2);
 }
 assert.ok(S.s>65);
});

import {createHoustonTraffic} from '../src/render/houston-traffic.js';
function stretch(x,end,lanes=1,h='motorway'){
 return {r:{h,l:lanes,w:lanes*3.5+1.2,o:1,r:'I 45'},f:{n:2,pts:[x,0,end,0],cum:[0,end-x],m:[1,1],nx:[0,0],nz:[1,1]},cy:.16};
}
function rig(ln,h='motorway'){
 const T2=createHoustonTraffic({net:[stretch(0,500,ln,h)],mkCar:()=>({len:4.7}),rand:()=>.42,budget:120});
 T2.tick(.04,410,0,180);
 const c=T2.carriageways[0],z=(ln-1)*1.75;
 for(const lane of c.lanes){
   lane.splice(5);
   lane.forEach((car,i)=>Object.assign(car,{u:450+i*8,v:0}));
 }
 T2.forEach(()=>{});
 const S={kind:'car',phase:'drive',mode:'tour',p:new T.Vector3(442,.16,z),hd:Math.PI/2,s:442,v:0,odo:0,remain:1158,route:[0,1600].map(x=>({x,z,y:.16,s:x,lx:0,lz:1,ln,lw:3.5,ff:65,h})),yawRate:0,obj:new T.Group()};
 const drive=step(signal,S,()=>T2,stalledQueue,passTarget,laneMotion,laneHeading,tourHeading);
 const tick=()=>{T2.tick(.05,S.p.x,z,180);T2.forEach(()=>{},.05);drive(.05)};
 return {T2,S,c,tick};
}
for(const [n,h] of [[1,'motorway'],[3,'motorway'],[1,'primary'],[1,'residential']])test('coupled tour and traffic clear a missing connection '+n+' '+h,()=>{
 const {S,T2,tick}=rig(n,h);
 for(let i=0;i<2400&&S.s<550;i++)tick();
 assert.ok(S.s>=550,'tour at '+S.s+' m, '+T2.stats.cars+' cars');
});

test('two hours of repeated tour traffic at the same streaming boundary',()=>{
 const {S,T2,c,tick}=rig(1);
 let trips=0,elapsed=0;
 for(let i=0;i<144000;i++){
  tick();elapsed+=.05;
  if(S.s>=545){
    trips++;elapsed=0;
    // Unload and reload the same road. Give each run a fresh stationary queue.
    for(let j=0;j<12;j++)T2.tick(.05,12000,0,180);
    for(let j=0;j<12;j++)T2.tick(.05,442,0,180);
    const lane=c.lanes[0];lane.splice(5);
    assert.ok(lane.length>0);
    lane.forEach((car,j)=>Object.assign(car,{u:450+j*8,v:0}));
    T2.forEach(()=>{});
    S.s=442;S.v=0;S.p.set(442,.16,0);S.remain=1158;
    S._si=0;S.waitOrigin=null;
  }
  assert.ok(elapsed<90,'tour did not resume');
 }
 assert.ok(trips>100&&T2.stats.retiredEnds>=trips);
});
test('the wait chain cannot clear a traffic control or a real blocked lane',()=>{
 const {T2,c}=rig(1);
 const lane=c.lanes[0],head=lane.at(-1);
 for(const v of lane)v.stopTime=80;
 c.stops=[{u:head.u+5}];
 assert.equal(T2.recoverQueue(lane[0]),false);
 c.stops=null;c.obstacles=[{lane:0,u:head.u+9,radius:4}];
 assert.equal(T2.recoverQueue(lane[0]),false);
 c.obstacles=null;head.v=3;
 assert.equal(T2.recoverQueue(lane[0]),false);
 head.v=0;
 assert.equal(T2.recoverQueue(lane[0]),true);
 assert.equal(lane.includes(head),false);
});
test('queued tour car resumes on a late connection without retiring the queue',()=>{
 const {T2,S,tick}=rig(1);
 for(let i=0;i<100;i++)tick();
 T2.addTile('east',[stretch(500,2600)]);
 for(let i=0;i<1200&&S.s<550;i++)tick();
 assert.ok(S.s>=550);assert.equal(T2.stats.recovered,0);
});

test('unrelated moving traffic farther down a freeway cannot mask a broken leader',()=>{
 const {T2,c}=rig(1),lane=c.lanes[0];
 for(const v of lane)v.stopTime=65;
 const head=lane.at(-2);head.u=440;
 lane.splice(0,lane.length-2);
 lane.at(-1).u=495;lane.at(-1).v=18;
 assert.equal(T2.recoverQueue(head),true);
 assert.equal(lane.length,1);
 assert.equal(lane[0].v,18);
});
