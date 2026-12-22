import {Vector3} from 'three';

// Trace a short approach backwards from the nearest loaded sidewalk.
// Retain each corner crossing as a separate leg for the traffic check.
export function approach(end,roads,choose,max=590){
 const legs=[],seen=new Set();
 let p=end.pos.clone(),path={...end},total=0;
 for(let k=0;k<22&&path&&!seen.has(path.a);k++){
   seen.add(path.a);
   const {a,dir,c}=path;
   for(let i=path.i;i>=0&&i<a.length;i+=dir){
     const next=new Vector3().fromArray(a,i);
     const d=p.distanceTo(next);
     if(d<.01){path.joining=false;continue;}
     const joining=!!path.joining;
     if(!joining)path.yaw=Math.atan2(next.x-p.x,next.z-p.z);
     if(total+d>max){
       if(joining)break;
       next.lerp(p,1-(max-total)/d);
     }
     const len=p.distanceTo(next);
     legs.push({to:p,c,a,i:i-dir,dir:-dir,joining,len,remaining:total+len,
       bearing:Math.atan2(p.x-next.x,p.z-next.z)});
     total+=len;p=next;path.joining=false;
     if(total>=max-.01)break;
   }
   if(total>=max-.01||!Number.isFinite(path.yaw))break;
   path=choose(roads,path,p,0);
   if(path&&path.joining&&p.distanceTo(new Vector3().fromArray(path.a,path.i))>max-total)break;
 }
 if(legs[0])legs[0].i=end.dir>0?end.i-3:end.i+3;
 return {start:p,legs:legs.reverse(),total};
}
const eta=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'});
export function guideLine(legs,index,gap,speed,paused,now=Date.now()){
 const leg=legs[index];
 if(!leg)return '';
 let until=gap,cue='Reach route end';
 for(let j=index+1;j<legs.length;j++){
   const next=legs[j];
   if(!next.joining){
     const a=next.bearing-leg.bearing;
     if(Math.cos(a)<.77||next.c.name!==leg.c.name){
       cue=(Math.cos(a)>.77?'Continue':Math.sin(a)>0?'Left':'Right')+(next.c.name?' on '+next.c.name:'');break;
     }
   }
   until+=next.len;
 }
 const left=Math.max(0,leg.remaining-leg.len+gap),mins=left/speed/60;
 return cue+' in '+Math.round(until*3.28084)+' ft · '+(left/1609.344).toFixed(2)+' mi left · '+(paused?'Paused':Math.max(1,Math.ceil(mins))+' min · ETA '+eta.format(now+mins*60000)+' CT');
}

// Find a connected path from the GPS projection. Keep crossings explicit.
export function fromLocation(start,roads,dest){
 const links=new Map(),seen=new Map(),queue=[];
 for(const c of roads)for(const node of [c.from,c.to]){
   if(node==null)continue;
   if(!links.has(node))links.set(node,[]);
   links.get(node).push(c);
 }
 const goal=new Vector3(dest.x,0,dest.z);
 let best=null,distance=Infinity;
 function visit(c,a,dir,i,p,prev){
   let last=prev;
   for(;i>=0&&i<a.length;i+=dir){
     const to=new Vector3().fromArray(a,i);
     const joining=!!last&&last.a!==a;
     const len=p.distanceTo(to);
     if(len>.001){
       const delta=to.clone().sub(p);
       const ratio=joining?1:Math.max(0,Math.min(1,goal.clone().sub(p).dot(delta)/(len*len)));
       const near=p.clone().lerp(to,ratio),gap=near.distanceTo(goal);
       const leg={a,c,i,dir,joining,len,to,prev:last,bearing:Math.atan2(delta.x,delta.z)};
       if(gap<distance&&ratio>.001&&!joining){distance=gap;best={...leg,len:len*ratio,to:near}}
       last=leg;
     }
     p=to;
   }
   queue.push({node:dir>0?c.to:c.from,p,last});
 }
 const hi=start.dir>0?start.i:start.i+3;
 visit(start.c,start.a,3,hi,start.pos,null);visit(start.c,start.a,-3,hi-3,start.pos,null);
 for(let k=0;k<queue.length&&k<4000&&distance>2;k++){
   const {node,p,last}=queue[k];
   for(const c of links.get(node)||[])for(const a of c.f.walks){
     const dir=c.from===node?3:-3,i=dir>0?0:a.length-3;
     if(c.f===start.c.f||last?.a===a||Math.abs(p.y-a[i+1])>.6||Math.hypot(p.x-a[i],p.z-a[i+2])>19)continue;
     const mask=dir>0?1:2;
     if((seen.get(a)||0)&mask)continue;
     seen.set(a,(seen.get(a)||0)|mask);
     visit(c,a,dir,i,p,last);
   }
 }
 const legs=[];let total=0;
 for(let l=best;l;l=l.prev){total+=l.len;legs.push({...l,prev:null,remaining:total})}
 return {legs:legs.reverse(),total,start:start.pos,distance};
}
