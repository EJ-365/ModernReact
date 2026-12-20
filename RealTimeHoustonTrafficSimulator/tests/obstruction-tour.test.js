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
`+take('  function sampleAt(','  /* sharpest')+take('  function leaderAhead(','  function cruiseMps(')+take('  function laneClear(','  /* car horn:')+take('  function laneStep(','  const isFwy')+take('  function stepCar(','  /* time to go along')+';return stepCar;');
import test from 'node:test';
for(const scenario of ['disabled','red','queue','busy','block','freeway','freewayBusy','freewayRed','moving'])test('tour obstruction '+scenario,()=>{
const S={kind:'car',phase:'drive',mode:'tour',p:new T.Vector3(),hd:Math.PI/2,s:0,v:0,odo:0,remain:600,route:[0,600].map(x=>({x,z:0,y:0,s:x,lx:0,lz:1,ln:2,lw:3.5,ff:45,h:'primary'})),yawRate:0,obj:new T.Group()};
const c={active:true,x0:0,x1:600,z0:-12,z1:12,lanes:[[],[]]};
const stalled={c,stopTime:10,v:0,_px:8,_py:0,_pz:0,_fx:1,_fz:0,len:4.7,u:8};
if(scenario==='block')c.obstacles=[{x:12,y:0,z:0,fx:1,fz:0,radius:6,c}];else c.lanes[0].push(stalled);
if(scenario==='queue')c.lanes[0].push({...stalled,u:15,_px:15});
if(scenario==='busy')c.lanes[1].push({...stalled,u:-6,_px:-6,_pz:-3.5,v:12});
if(scenario.startsWith('freeway')||scenario==='moving'){
 c.h='motorway';c.L=600;
 for(let n=1;n<=6;n++)c.lanes[0].push({...stalled,u:8+7*n,_px:8+7*n});
 if(scenario==='freewayBusy')c.lanes[1].push({...stalled,u:-9,_px:-9,_pz:-3.5,v:15});
 if(scenario==='freewayRed')c.lanes[0].at(-1).approach=true;
 if(scenario==='moving')c.lanes[0].at(-1).v=3;
}
const traffic={active:new Set([c])};
if(scenario==='red')traffic.signalsNear=(x,z,r,cb)=>cb(4,0,0,0,1,1,0,'r',4);
const tick=step(signal,S,()=>traffic,stalledQueue,passTarget,laneMotion,laneHeading,tourHeading);
for(let i=0;i<400;i++)tick(.04);

if(['disabled','block','freeway'].includes(scenario))assert.ok(S.p.x>20);else assert.ok(S.p.x<4);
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
