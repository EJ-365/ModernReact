import {frame} from '../src/render/houston-roads.js';
import {readFileSync} from 'node:fs';
import {createHoustonTraffic} from '../src/render/houston-traffic.js';
import {routeIndex,dijkstra,edgeCost,nearestCwList} from '../src/route/houston-route.js';
import {ready,routeSolver,visibleIds,status,rainBatch} from '../src/engine/runtime.js';
import assert from 'node:assert/strict';
await ready;
const T=createHoustonTraffic({net:JSON.parse(readFileSync('public/data/houston/roads-major.json')).roads.map(r=>({r,f:frame(r.p,null),cy:.16}))});
const C=T.carriageways,opts={trafficAware:true},idx=routeIndex(C);
const pick=(x,z)=>nearestCwList(C,x,z,3500,8,true).map(x=>x.c);
const a={c:pick(-21500,20500)[0]},goals=new Set(pick(25800,24200));
function js(){return dijkstra(a,goals,routeIndex(C),opts)}
function rust(){return routeSolver(T.routeGraph||idx,e=>edgeCost(e,opts),T.roadRevision)(a,goals)}
const expected=js();console.log('roads',C.length,'path',expected?.length);
const once=rust();assert.ok(expected);assert.ok(expected.every((e,i)=>e===once[i]));
function median(name,fn,rounds=11,repeat=1){
 const samples=[];
 for(let i=-3;i<rounds;i++){
 const t=performance.now();for(let j=0;j<repeat;j++)fn();if(i>=0)samples.push((performance.now()-t)/repeat);
 }
 console.log(name,samples.sort((a,b)=>a-b)[rounds>>1].toFixed(4),'ms');
}
median('JS graph + route',js);
median('JS reuse graph',()=>dijkstra(a,goals,idx,opts));
median('Rust rebuild topology',()=>routeSolver(idx,e=>edgeCost(e,opts))(a,goals));
median('Rust reuse topology + update costs',rust);
const n=100000,arr=k=>Float32Array.from({length:n},(_,i)=>(i*k%60000)-30000);
const rec={N:n,cx:arr(17),cy:new Float32Array(n),cz:arr(29),rr:new Float32Array(n).fill(5)},ids=new Uint32Array(n);
function base(){let j=0;for(let i=0;i<n;i++){const x=rec.cx[i],y=rec.cy[i]-10,z=rec.cz[i],r=rec.rr[i],d=r+Math.min(4000,r*1000);if(x*x+y*y+z*z<=d*d)ids[j++]=i}return j}
const scan=()=>visibleIds(rec,0,10,0,4000,1000);
assert.deepEqual([...scan()],[...ids.slice(0,base())]);
median('JS scan',base,21,15);median('Rust cached scan',scan,21,15);
const count=6200,rainDrop=new Float32Array(count*3),output=new Float32Array(count*6),eye={x:50,z:10},height=20,dt=.016,rainF=1,windX=.2,windZ=-.1,reach=35,burst=1;
const loop=(v,length)=>v-Math.floor(v/length)*length;
const p={setXYZ(i,x,y,z){output[3*i]=x;output[3*i+1]=y;output[3*i+2]=z}};
const rand=()=>1,spawnSplash=()=>{};
function rainJS(){
for(let i=0;i<count;i++){
        const j=i*3,weight=.6+((i*83)%211)/352;
        // Interleave near droplets with a more distant curtain in the same draw.
        const span=i%4===0?reach*.53:reach;
        const floor=Math.max(.4,height-span*.45),depth=span*.88;
        const speed=(4.1+rainF*5.4)*weight*burst;
        const fall=speed*dt,oldY=rainDrop[j+1];
        const x=eye.x+loop(rainDrop[j]+windX*fall-eye.x+span*.5,span)-span*.5;
        const z=eye.z+loop(rainDrop[j+2]+windZ*fall-eye.z+span*.5,span)-span*.5;
        const y=floor+loop(oldY-fall-floor,depth);
        if(floor===.4&&oldY>=floor&&oldY-fall<floor&&rand()<rainF*.55)spawnSplash(x,z,rainF);
        rainDrop[j]=x;rainDrop[j+1]=y;rainDrop[j+2]=z;
        const len=speed*(.036+.036*rainF)*Math.min(3,Math.max(.78,span/28));
        p.setXYZ(i*2,x,y,z);
        p.setXYZ(i*2+1,x-windX*len,y+len,z-windZ*len);
      }
}
function rainCpp(){rainBatch(rainDrop,output,count,eye,height,dt,rainF,windX,windZ,reach,burst,rand,spawnSplash)}
rainJS();const first=output.slice();rainDrop.fill(0);rainCpp();assert.deepEqual(first,output);
median('JS rain',rainJS,17,50);median('C++ rain incl copy',rainCpp,17,50);
console.log(status())
