// Shared vertices from Houston's OSM road tiles, including cross-tile joins.
import points from './circle-nodes.json' with {type:'json'};
const key=(x,z)=>Math.round(x*10)*1e7+Math.round(z*10);
const nodes=new Map(points.map(([x,z,w])=>[key(x,z),w]));
export const circleAt=(x,z)=>nodes.get(key(x,z));
export function circleArcs(road){
 const p=road.p,arcs=[];
 let start=0;
 for(let i=2;i<p.length;i+=2){
  if(i<p.length-2&&!circleAt(p[i],p[i+1]))continue;
  const q=p.slice(start,i+2);
  start=i;
  const smooth=[];
  for(let j=0;j<q.length-2;j+=2){
   const x=q[j],z=q[j+1],u=q[j+2],v=q[j+3],d=Math.hypot(x-u,z-v);
   smooth.push(x,z);
   const a=Math.max(0,j-2),b=Math.min(q.length-2,j+4);
   const k=d/(Math.hypot(u-q[a],v-q[a+1])||1),l=d/(Math.hypot(q[b]-x,q[b+1]-z)||1);
   const count=Math.min(8,Math.ceil(d/2.4));
   for(let m=1;m<count;m++){
    const t=m/count,h=t*t*(3-2*t),s=t*(1-t)**2*k,r=-t*t*(1-t)*l;
    smooth.push(x+(u-x)*h+(u-q[a])*s+(q[b]-x)*r,z+(v-z)*h+(v-q[a+1])*s+(q[b+1]-z)*r);
   }
  }
  arcs.push({...road,o:1,p:smooth.concat(q.slice(-2))});
 }
 return arcs;
}
// Look through short arc boundaries for approaching vehicles. Leave an
// empty gap around the ring rather than filling every slot in a queue.
export function circleFull(first){
 let road=first,length=0,used=0,hasExit=false;
 for(let i=0;i<48;i++){
  length+=road.L*road.nl;
  for(const lane of road.lanes||[])for(const car of lane)used+=car.len+2.5;
  let next=null;
  for(const {c} of road.next){
   if(!c.active)continue;
   if(c.circle)next=c;
   else if(c.lanes?.some(l=>!l.length||l[0].u>10||l[0].v>1))hasExit=true;
  }
  if(!next)return !hasExit;
  if(next===first)return !hasExit||used>length*.64;
  road=next;
 }
 return false;
}
export function circulatingTraffic(road){
 for(const prev of road.prev||[]){
  if(!prev.circle||!prev.active)continue;
  for(const lane of prev.lanes||[]){
   const car=lane.at(-1);
   if(car&&prev.L-car.u<car.len*.5+2+car.v*2.1)return true;
  }
 }
 return false;
}
export function tourYieldGap(T,path,i,s){
 if(!T?.nearby||path[i].circle)return Infinity;
 for(let j=i+1;j<path.length&&path[j].s-s<38;j++){
  const p=path[j];if(!p.circle)continue;
  for(const c of T.nearby(p.x,p.z,35)){
   if(!c.circle||!c.active||Math.abs(c.y0-p.y)>2)continue;
   for(const lane of c.lanes||[])for(const car of lane){
    if(car._px==null)continue;
    const dx=p.x-car._px,dz=p.z-car._pz;
    const ahead=dx*car._fx+dz*car._fz,range=car.len/2+3+car.v*2.4;
    if(ahead>-3&&dx*dx+dz*dz<range*range)return Math.max(0,p.s-s-4);
   }
  }
  break;
 }
 return Infinity;
}
