import {signal} from '../src/render/indicators.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {isolated,passTarget} from '../src/render/obstructions.js';
import {laneHeading,laneMotion,tourHeading} from '../src/core/tour-steering.js';
const src=fs.readFileSync('src/tour.js','utf8');
function take(a,b){return src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))}
const step=new Function('laneSignal','S','getTraffic','isolated','passTarget','laneMotion','laneHeading','tourHeading',`
const o={},houstonTour=()=>true,curveLimit=()=>20,cruiseMps=()=>16,tourYieldGap=()=>Infinity,horn=()=>{},rollTour=()=>{},roadTitle=()=>'Street',fixFinalLeg=()=>{};
`+take('  function sampleAt(','  /* sharpest')+take('  function leaderAhead(','  function cruiseMps(')+take('  function laneClear(','  /* car horn:')+take('  function laneStep(','  const isFwy')+take('  function stepCar(','  /* time to go along')+';return stepCar;');
import test from 'node:test';
for(const scenario of ['disabled','red','queue','busy','block'])test('tour obstruction '+scenario,()=>{
const S={kind:'car',phase:'drive',mode:'tour',p:new T.Vector3(),hd:Math.PI/2,s:0,v:0,odo:0,remain:600,route:[0,600].map(x=>({x,z:0,y:0,s:x,lx:0,lz:1,ln:2,lw:3.5,ff:45,h:'primary'})),yawRate:0,obj:new T.Group()};
const c={active:true,x0:0,x1:600,z0:-12,z1:12,lanes:[[],[]]};
const stalled={c,stopTime:10,v:0,_px:8,_py:0,_pz:0,_fx:1,_fz:0,len:4.7,u:8};
if(scenario==='block')c.obstacles=[{x:12,y:0,z:0,fx:1,fz:0,radius:6,c}];else c.lanes[0].push(stalled);
if(scenario==='queue')c.lanes[0].push({...stalled,u:15,_px:15});
if(scenario==='busy')c.lanes[1].push({...stalled,u:-6,_px:-6,_pz:-3.5,v:12});
const traffic={active:new Set([c])};
if(scenario==='red')traffic.signalsNear=(x,z,r,cb)=>cb(4,0,0,0,1,1,0,'r',4);
const tick=step(signal,S,()=>traffic,isolated,passTarget,laneMotion,laneHeading,tourHeading);
for(let i=0;i<400;i++)tick(.04);

if(['disabled','block'].includes(scenario))assert.ok(S.p.x>20);else assert.ok(S.p.x<4);
});
