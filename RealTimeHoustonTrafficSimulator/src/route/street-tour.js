import {nearbyStarts} from './departure.js';
const key=(x,z)=>Math.round(x*2)*1000000+Math.round(z*2);
const local=c=>!c.circle&&!c.link&&!/^(motorway|trunk)|_link$/.test(c.h);
function point(c,i){
 const f=c.f,off=(c.hw-.6-.5*c.laneW)*c.sign*f.m[i];
 return {x:f.pts[2*i]+off*f.nx[i],z:f.pts[2*i+1]+off*f.nz[i],y:c.y0+(f.ys?.[i]||0)+.02,
  circle:c.circle,ff:c.ff,name:c.name||'',ref:c.ref||'',h:c.h,ln:c.nl||1,lw:c.laneW,lx:f.nx[i]*c.sign,lz:f.nz[i]*c.sign,nodeX:f.pts[2*i],nodeZ:f.pts[2*i+1]};
}
// Index shared vertices, including intersections within a longer OSM way.
// Reverse search lets one pass compare both directions at several driveways.
export function streetTour(C,origin,dest,drives=[],blocked=()=>false,wide=false){
 const incoming=new Map(),cost=new Map(),next=new Map(),heap=[];
 const push=(id,d)=>{
  if(d>=(cost.get(id)??Infinity))return false;
  cost.set(id,d);let i=heap.length;
  while(i&&heap[(i-1)>>1][0]>d){heap[i]=heap[(i-1)>>1];i=(i-1)>>1}
  heap[i]=[d,id];return true;
 };
 const pop=()=>{
  const first=heap[0],last=heap.pop();
  if(heap.length){let i=0;
   for(;;){let j=2*i+1;if(j>=heap.length)break;
    if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;
    if(heap[j][0]>=last[0])break;heap[i]=heap[j];i=j}
   heap[i]=last;
  }return first;
 };
 const node=(c,i)=>{
  const f=c.f;
  const id=key(f.pts[2*i],f.pts[2*i+1]);
  return i&&i<f.n-1&&(f.ys?.[i]||0)>2?id+':'+Math.round(f.ys[i]):id;
 };
 const radius=wide?650:180,candidates=[],near=C.filter(c=>local(c)&&c.x0<=origin.x+radius&&c.x1>=origin.x-radius&&c.z0<=origin.z+radius&&c.z1>=origin.z-radius);
 for(const drive of [...drives.slice(0,18),null]){
  const pt=drive||origin;
  for(const a of nearbyStarts(near,drive?drive.rx:pt.x,drive?drive.rz:pt.z,drive?1.5:radius,drive?4:wide?180:30)){
   const c=a.c,i=a.i,j=i+c.sign;
   if((c.f.ys?.[i]||0)>2)continue;
   const p=point(c,i),q=point(c,j);
   for(const k of ['x','y','z'])p[k]+=(q[k]-p[k])*a.t;
   const dist=Math.hypot(pt.x-p.x,pt.z-p.z);
   let start=drive||{x:p.x,z:p.z};
   if(drive&&dist>16)continue;
   if(drive&&[0,.25,.5,.75].some(t=>blocked(pt.x+(p.x-pt.x)*t,pt.z+(p.z-pt.z)*t)))continue;
   candidates.push({id:node(c,j),p,q,start,drive,score:(drive?0:500)+Math.hypot(origin.x-start.x,origin.z-start.z)*2+dist});
  }
 }
 if(!candidates.length)return null;
 const targets=new Set(candidates.map(a=>a.id));
 for(const c of C){
  const f=c.f;
  let prev=node(c,c.sign>0?0:f.n-1);
  for(let i=c.sign>0?1:f.n-2;i>=0&&i<f.n;i+=c.sign){
   const id=node(c,i);
   if(prev!==id){
    incoming.set(id,{c,i,prev,more:incoming.get(id)});
    if(local(c)&&Math.abs(f.pts[2*i]-dest.x)<950&&Math.abs(f.pts[2*i+1]-dest.z)<950){
     const d=Math.hypot(f.pts[2*i]-dest.x,f.pts[2*i+1]-dest.z);
     if(d<950)push(id,d*2);
    }
   }
   prev=id;
  }
 }
 let winner=null,best=Infinity;
 while(heap.length){
  const [d,id]=pop();if(d>best)break;if(d!==cost.get(id))continue;
  if(targets.has(id))for(const a of candidates){
   if(a.id!==id||d+a.score>=best)continue;
   best=d+a.score;winner=a;
  }
  for(let e=incoming.get(id);e;e=e.more){
   const {c,i,prev}=e;
   const length=Math.abs(c.f.cum[i]-c.f.cum[i-c.sign]);
   if(push(prev,d+Math.max(.01,length/Math.max(4,c.ff*.447))))next.set(prev,{c,i,id});
  }
 }
 if(!winner)return null;
 const {start,p,q,drive}=winner;
 const path=[];
 function add(a){
  const b=path.at(-1),gap=b?Math.hypot(a.x-b.x,a.z-b.z):0;
  if(b&&gap<.05)return;
  a.s=(b?.s||0)+gap;path.push(a);
 }
 if(drive){
  const len=Math.hypot(q.x-p.x,q.z-p.z)||1;
  const r=Math.min(3,len*.45);
  for(let j=0;j<9;j++){
   const t=j/9,u=1-t;
   add({...p,x:u*u*start.x+(1-u*u)*p.x+t*t*r*(q.x-p.x)/len,
    z:u*u*start.z+(1-u*u)*p.z+t*t*r*(q.z-p.z)/len,departure:true,ln:1,ff:7});
  }
  add({...p,x:p.x+r*(q.x-p.x)/len,z:p.z+r*(q.z-p.z)/len});
 }else add(p);
 add(q);
 for(let e=next.get(winner.id);e;e=next.get(e.id)){
  add(point(e.c,e.i-e.c.sign));add(point(e.c,e.i));
 }
 return path.length>1?path:null;
}
