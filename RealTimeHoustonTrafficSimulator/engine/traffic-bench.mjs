import {createHoustonTraffic} from '../src/render/houston-traffic.js';
import {frame,frameJS} from '../src/render/houston-roads.js';
import {postedMph} from '../src/render/road-alignment.js';
import {ready,status} from '../src/engine/runtime.js';
import fs from 'node:fs';
await ready;
const roads=JSON.parse(fs.readFileSync('public/data/houston/roads-major.json')).roads;
const median=a=>a.sort((a,b)=>a-b)[a.length>>1];
const long=roads.filter(r=>r.p.length>=32);
console.log('road polylines',long.length);
for(const fn of [frameJS,frame]){
 const times=[];let sum=0;
 for(let j=0;j<20;j++){
   const t=performance.now();
   for(const r of long)sum+=fn(r.p,null).cum.at(-1);
   if(j>4)times.push(performance.now()-t);
 }
 console.log(fn.name,median(times),sum);
}
const net=roads.map(r=>({r:{...r,mph:postedMph(r)},f:frameJS(r.p,null),cy:.16}));
function setup(fn){
 let seed=23;
 return fn({net,rand:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),budget:3200,mkCar:()=>({len:5,aggr:1})});
}
const models=[createHoustonTraffic];
if(process.argv[2])models.unshift((await import(process.argv[2])).createHoustonTraffic);
const sims=models.map(setup),samples=models.map(()=>[]);
for(let i=0;i<400;i++){
 for(const j of (i%2?[...sims.keys()]:[...sims.keys()].reverse())){
 const t=performance.now(),sim=sims[j];sim.tick(.04,60+i*4,60,1900);sim.forEach(()=>{},.04);
 if(i>=100)samples[j].push(performance.now()-t);
 }
}
for(const [i,sim] of sims.entries())console.log('tick + placement',median(samples[i]),'ms',sim.stats.cars,'vehicles',sim.stats.laneChanges,'changes');
console.log(status());
