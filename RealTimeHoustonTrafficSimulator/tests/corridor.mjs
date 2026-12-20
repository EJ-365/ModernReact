// Optional longer coupled road test. Run from Simulator with node tests/corridor.mjs 125 650.
// Uses real Houston roads and signals, a fixed cruise target, and no browser or live feeds.
import {createHoustonTraffic} from '../src/render/houston-traffic.js';
import {findRouteDetailed} from '../src/route/houston-route.js';
import {followLane} from '../src/core/tour-steering.js';
import {frame,profile,solveHeights} from '../src/render/houston-roads.js';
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
const {roads}=JSON.parse(fs.readFileSync('public/data/houston/roads-major.json'));
const list=roads.filter(r=>r.p.some((x,i)=>!(i%2)&&x>16500&&x<32500&&r.p[i+1]>17000&&r.p[i+1]<29500));
const {H,ends}=solveHeights(list);
const net=list.map((r,i)=>{const prof=profile(r,ends[i],H);return {r,f:frame(prof?.p||r.p,prof?.ys),cy:.16}});
const signals=JSON.parse(fs.readFileSync('public/data/houston/signals.json')).s;
let seed=Number(process.argv[2]||125);
const sim=createHoustonTraffic({net,baseY:.25,rand:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),mkCar:()=>({len:4.8}),budget:Number(process.argv[3]||650)});
sim.setSignals(signals);
const plan=findRouteDetailed(sim,22137,24600,29560,23510,{local:false});
if(!plan)throw Error('no route');
const P=followLane(plan.path),end=P.at(-1).s;
console.log(Math.round(end),P.length,[...new Set(P.map(p=>p.name))].slice(0,15));
const S={kind:'car',mode:'tour',phase:'drive',p:new T.Vector3(P[0].x,P[0].y,P[0].z),hd:Math.atan2(P[1].x-P[0].x,P[1].z-P[0].z),s:0,v:0,odo:0,remain:end,route:P,yawRate:0,obj:new T.Group()};
const drive=step(signal,S,()=>sim,stalledQueue,passTarget,laneMotion,laneHeading,tourHeading);
let still=0,longest=0;
for(let i=0;i<12000&&S.s<end-10;i++){
 sim.tick(.1,S.p.x,S.p.z,180);sim.forEach(()=>{},.1);drive(.05);drive(.05);
 still=S.v<.2?still+1:0;longest=Math.max(longest,still);
 if(still>900){console.log('standstill',S.p,S.stalledFor,S.lane,S.bypass?.until,P[S._si]);break}
}
console.log('distance',S.s,'longest wait',longest/10,sim.stats);

assert.ok(S.s>=end-11,'stalled before East NASA Parkway');
assert.ok(P.some(p=>p.name==='NASA Bypass'));
