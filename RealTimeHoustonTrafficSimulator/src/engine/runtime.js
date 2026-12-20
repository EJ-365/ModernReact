import rust from './core-bytes.js';
import cpp from './rain-bytes.js';

// The script and its embedded modules are cached atomically. No CDN, MIME,
// cross-origin isolation or separate binary fetch required.
const engines={};
export const metrics={follow:0,roadFrames:0,routes:0,culls:0,rain:0,failed:0};
const enabled=typeof WebAssembly!=='undefined'&&!/[?&]engine=js\b/.test(globalThis.location?.search||'');
function disable(id,error){
  delete engines[id];metrics.failed++;
  console.warn('HTS fallback',id,error);
}
async function boot(id,encoded){
  if(!enabled)return;
  try {
    const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
    const {instance}=await WebAssembly.instantiate(bytes,{});
    engines[id]=instance.exports;
  }catch(e){disable(id,e)}
}
export const ready=Promise.all([boot('rust',rust),boot('cpp',cpp)]);
export function status(){return {...metrics,rust:!!engines.rust,cpp:!!engines.cpp}}
if(typeof window!=='undefined')window.htsEngineStatus=status;

// One packed adjacency table per route request. Retry different starting
// streets against the same traffic snapshot. Never retain a streamed tile.
const tables=new WeakMap();let current;
export function routeSolver(byFrom,cost,revision){
  const e=engines.rust;
  if(!e||byFrom.size<128)return;
  let table=tables.get(byFrom);
  if(!table||table.revision!==revision){
  const order=[],id=new Map(),ranges=new Map();
  for(const [key,list] of byFrom){
    const begin=order.length;
    for(const road of list){id.set(road,order.length);order.push(road)}
    ranges.set(key,[begin,order.length]);
  }
  table={order,id,ranges,revision};
  if(revision!=null)tables.set(byFrom,table);
  }
  const {order,id,ranges}=table;
  const n=order.length;
  if(!n||n>350000||id.size!==n)return;
  try{
    const reuse=current?.token===table.token&&!!table.token;
    current=null;
    const ptr=e.roads(n);
    if(!ptr)return;
    const words=new Uint32Array(e.memory.buffer,ptr,n*6),data=new Float64Array(e.memory.buffer,ptr,n*3);
    for(let i=0;i<n;i++){
      const road=order[i];
      const w=cost(road); if(!Number.isFinite(w)||w<0)return;
      data[3*i]=w;if(reuse)continue;
      const r=ranges.get(road.to);words[6*i+2]=r?.[0]??0;words[6*i+3]=r?.[1]??0;words[6*i+4]=0;
    }
    table.token??={};
    const owner=current={token:table.token};
    return (start,goals)=>{
      if(current!==owner||engines.rust!==e||!id.has(start.c))return;
      try{
        const flags=new Uint32Array(e.memory.buffer,ptr,n*6);
        for(const g of goals)if(id.has(g))flags[6*id.get(g)+4]=1;
        const size=e.solve(id.get(start.c));
        // solve may have grown linear memory.
        const fresh=new Uint32Array(e.memory.buffer,ptr,n*6);
        for(const g of goals)if(id.has(g))fresh[6*id.get(g)+4]=0;
        metrics.routes++;
        if(!size)return null;
        const path=new Uint32Array(e.memory.buffer,e.path(),size),seq=[];
        for(let i=size-1;i>=0;--i)seq.push(order[path[i]]);
        return seq;
      }catch(err){disable('rust',err)}
    };
  }catch(err){disable('rust',err)}
}
let nextKey=1;
export function releaseIds(rec){
  if(rec.keyWasm&&engines.rust){
    try{engines.rust.spheres(rec.keyWasm,0)}catch(err){disable('rust',err)}
  }
  rec.keyWasm=rec.ptrWasm=0;
}
export function visibleIds(rec,x,y,z,far,k){
  const e=engines.rust,n=rec.N;
  if(!e||n<1024||n>262144)return;
  try{
    if(!rec.keyWasm){
      const key=nextKey++,ptr=e.spheres(key,n);
      if(!ptr)return;
      const a=new Float32Array(e.memory.buffer,ptr,n*4);
      a.set(rec.cx);a.set(rec.cy,n);a.set(rec.cz,n*2);a.set(rec.rr,n*3);
      rec.keyWasm=key;rec.ptrWasm=ptr;
    }
    const count=e.visible(rec.keyWasm,x,y,z,far,k);
    metrics.culls++;
    return new Float32Array(e.memory.buffer,rec.ptrWasm+16*n,count);
  }catch(err){disable('rust',err)}
}
export function rainBatch(input,out,n,eye,height,dt,f,wx,wz,reach,burst,rand,splash){
  const e=engines.cpp;
  if(!e||n>6200||n<128)return false;
  let hits;
  try{
    const mem=e.memory.buffer,buf=new Float32Array(mem,e.drops(),3*n);
    buf.set(input.subarray(0,n*3));
    const size=e.step(n,eye.x,eye.z,height,dt,f,wx,wz,reach,burst);
    hits=new Uint32Array(mem,e.impacts(),size);
    out.set(new Float32Array(mem,e.output(),6*n));input.set(buf);
    metrics.rain++;
  }catch(err){disable('cpp',err);return false}
  for(const i of hits)if(rand()<f*.55)splash(input[3*i],input[3*i+2],f);
  return true;
}

export function follow(v,target,gap,leader,headway,clearance,accel,mode){
  const e=engines.rust;
  if(!e)return;
  try{
    metrics.follow++;
    return e.follow(v,target,gap,leader,headway,clearance,accel,mode);
  }catch(err){disable('rust',err)}
}
let scratch;
export function roadFrame(pts,ys){
  const e=engines.rust,n=pts.length/2;
  if(!e||n<16||n>8192||!Number.isInteger(n))return;
  try{
    if(scratch?.buffer!==e.memory.buffer){
      const ptr=e.points();
      scratch=new Float64Array(e.memory.buffer,ptr,16384);
    }
    scratch.set(pts);
    const ptr=e.road_frame(n);
    if(!ptr)return;
    const a=new Float32Array(e.memory.buffer,ptr,n*4).slice();
    metrics.roadFrames++;
    return {n,pts,ys,nx:a.subarray(0,n),nz:a.subarray(n,n*2),m:a.subarray(n*2,n*3),cum:a.subarray(n*3)};
  }catch(err){disable('rust',err)}
}
