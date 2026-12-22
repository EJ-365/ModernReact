// Route in the full street corridor, independently of streamed render tiles.
import {curbStreet} from './render/residential-parking.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function nearest(edges,q){
 let best=Infinity,result;
 for(const e of edges){
   const {a,b}=e,dx=b.x-a.x,dz=b.z-a.z;
   const t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.z-a.z)*dz)/(dx*dx+dz*dz)));
   const x=a.x+t*dx,z=a.z+t*dz,d=(x-q.x)**2+(z-q.z)**2;
   if(d<best){best=d;result={x,z,e,t,out:[]}}
 }
 return result;
}
export function activeRoute(roads,start,goal){
 const nodes=new Map(),edges=[];
 function node(x,z){
   const id=Math.round(x*10)*2000000+Math.round(z*10);
   if(!nodes.has(id))nodes.set(id,{x,z,out:[]});
   return nodes.get(id);
 }
 function link(a,b,r){
   const len=distance(a,b);if(len<.001)return;
   const side=!r.j&&!r.b&&r.sidewalk!=='no'&&r.h!=='service'&&r.p.length>=4;
   const e={a,b,r,len,side};a.out.push(e);b.out.push(e);return e;
 }
 for(const r of roads){
   if(!/^(residential|living_street|unclassified|tertiary|secondary|primary|service|cycleway|footway|path)$/.test(r.h)||r.tunnel||r.access==='private')continue;
   const p=r.p;
   for(let j=2;j<p.length;j+=2){
     const e=link(node(p[j-2],p[j-1]),node(p[j],p[j+1]),r);
     if(e)edges.push(e);
   }
 }
 // Simplified polylines often omit the vertex at a T junction.
 const cells=new Map(),cell=(x,z)=>Math.floor(x/32)*10000+Math.floor(z/32);
 for(const n of nodes.values())if(n.out.length===1){
   const id=cell(n.x,n.z);
   if(!cells.has(id))cells.set(id,[]);
   cells.get(id).push(n);
 }
 for(const e of edges){
   if(e.r.b||e.r.y)continue;
   const {a,b,len}=e,dx=b.x-a.x,dz=b.z-a.z;
   for(let x=Math.floor((Math.min(a.x,b.x)-9)/32);x<=Math.floor((Math.max(a.x,b.x)+9)/32);x++)
   for(let z=Math.floor((Math.min(a.z,b.z)-9)/32);z<=Math.floor((Math.max(a.z,b.z)+9)/32);z++)
   for(const n of cells.get(x*10000+z)||[]){
     if(n.out[0].r===e.r||n.out[0].r.b||n.out[0].r.y)continue;
     const t=Math.max(0,Math.min(1,((n.x-a.x)*dx+(n.z-a.z)*dz)/(len*len)));
     const gap=Math.hypot(n.x-a.x-dx*t,n.z-a.z-dz*t);
     if(gap<(n.join?.gap??Math.min(9,(e.r.w||7)/2+3)))n.join={gap,e,t};
   }
 }
 for(const group of cells.values())for(const n of group)if(n.join){
   const {e,t}=n.join,{a,b,r}=e;
   const p=t<.001?a:t>.999?b:node(a.x+t*(b.x-a.x),a.z+t*(b.z-a.z));
   if(p!==a&&p!==b){link(a,p,r);link(p,b,r)}
   link(n,p,{h:'footway',p:[],w:.1,n:r.n});
 }
 function snap(q){
   const s=nearest(edges,q);
   if(!s||distance(q,s)>180)throw Error('No local street close to the pin');
   const {a,b,r}=s.e;
   if(distance(s,a)<.01)return a;if(distance(s,b)<.01)return b;
   link(a,s,r);link(s,b,r);return s;
 }
 const first=snap(start),last=snap(goal);
 if(first.e&&first.e===last.e)link(first,last,first.e.r);
 const heap=[];
 function push(n){
   const entry={n,f:n.cost+distance(n,last)};
   let i=heap.length;
   while(i&&heap[(i-1)>>1].f>entry.f){heap[i]=heap[(i-1)>>1];i=(i-1)>>1}
   heap[i]=entry;
 }
 first.cost=0;push(first);
 while(heap.length){
   const {n}=heap[0],end=heap.pop();
   if(heap.length){
     let i=0;
     while(2*i+1<heap.length){
       let j=2*i+1;if(heap[j+1]?.f<heap[j].f)j++;
       if(heap[j].f>=end.f)break;
       heap[i]=heap[j];i=j;
     }
     heap[i]=end;
   }
   if(n===last)break;
   if(n.done)continue;n.done=true;
   for(const e of n.out){
     const next=n===e.a?e.b:e.a;
     const cost=n.cost+e.len*(e.side?1:1.22);
     if(cost<(next.cost??Infinity)){next.cost=cost;next.prev=n;next.edge=e;push(next)}
   }
 }
 if(!last.prev)throw Error(first===last?'Already at this street':'No connected local route');
 const steps=[];
 for(let b=last;b.prev;b=b.prev){
   const a=b.prev,{r,len,side}=b.edge;
   const offset=(r.w||7)/2+(side?(curbStreet(r)?2.625:1.825):.82);
   const sign=r.sidewalk==='left'?-1:r.sidewalk==='right'?1:0;
   const k=offset/len*(sign?(a===b.edge.a?sign:-sign):1);
   const dx=-(b.z-a.z)*k,dz=(b.x-a.x)*k;
   const h=r.b?(/primary|secondary/.test(r.h)?1.6:.42):0;
   const point=p=>[p.x+dx,.35+h,p.z+dz];
   steps.push({a:point(a),b:point(b),name:r.n||'Local street',side});
 }
 const legs=[];
 function append(a,b,s,joining){
   const len=Math.hypot(...b.map((v,i)=>v-a[i]));
   if(len<.01&&joining){s.a=a;return}if(!len)return;
   legs.push({a:[...a,...b],i:3,dir:3,c:{name:s.name,hw:4,f:{}},joining,len,side:s.side,bearing:Math.atan2(b[0]-a[0],b[2]-a[2])});
 }
 let prev;
 for(const s of steps.reverse()){
   if(prev)append(prev.b,s.a,s,true);
   append(s.a,s.b,s,false);prev=s;
 }
 let total=0;
 for(let i=legs.length-1;i>=0;i--){total+=legs[i].len;legs[i].remaining=total}
 return {legs,total,distance:Math.hypot(prev.b[0]-goal.x,prev.b[2]-goal.z)};
}
export async function routeTiles(start,goal,read){
 const [index,major]=await Promise.all([read('tiles/index.json'),read('roads-major.json')]);
 const t=index.tile,tiles=new Set(),count=Math.ceil(distance(start,goal)/(t*.45))||1;
 for(let i=0;i<=count;i++){
   const x=Math.floor((start.x+(goal.x-start.x)*i/count)/t),z=Math.floor((start.z+(goal.z-start.z)*i/count)/t);
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)tiles.add((x+a)+'_'+(z+b));
 }
 const roads=major.roads,queue=[];
 for(const layer of ['minor','local'])for(const key of index.layers[layer])if(tiles.has(key))queue.push('tiles/'+layer+'/'+key+'.json');
 await Promise.all(Array.from({length:5},async()=>{
   while(queue.length){const data=await read(queue.pop());for(const r of data.roads)roads.push(r)}
 }));
 return activeRoute(roads,start,goal);
}
