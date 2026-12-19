// Choose a pull-off behind the last junction. Points follow the outer lane.
export function curbPath(path,blocked=()=>false){
 const end=path.at(-1);
 if(!end)return path;
 for(let i=path.length-1;i>0;i--){
  const b=path[i],a=path[i-1];
  if(end.s-b.s>550)break;
  if(a.circle||a.departure||a.y>2||/^(motorway|trunk)|_link$/.test(a.h))continue;
  const len=Math.hypot(b.x-a.x,b.z-a.z);
  if(len<10)continue;
  const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
  const base=Math.max(4.3,(a.lw||3.5)/2+2.75);
  for(let back=Math.min(10,len*.34);back<len-6&&back<120;back+=6)for(const side of [base,base+1.35,base+2.7]){
   const x=b.x-dx*back-dz*side,z=b.z-dz*back+dx*side;
   if([-2.9,0,2.9].some(u=>[-1,0,1].some(v=>blocked(x+dx*u-dz*v,z+dz*u+dx*v))))continue;
   const out=path.slice(0,i),span=Math.min(16,len-back);
   for(let j=0;j<=10;j++){
    const t=j/10,u=len-back-span*(1-t),v=side*t*t*(3-2*t);
    const p={...a,x:a.x+u*dx-v*dz,z:a.z+u*dz+v*dx,y:a.y+(b.y-a.y)*u/len,
      ff:6,ln:1,parking:true,rr:null};
    const last=out.at(-1),d=Math.hypot(last.x-p.x,last.z-p.z);
    if(d>.02){p.s=last.s+d;out.push(p)}
   }
   return out;
  }
 }
 return path;
}

// Search forward through connected local streets if the approach is full.
// Build this small index only on a failed curb search, never in the frame loop.
export function parkingRoute(path,roads,blocked){
 const direct=curbPath(path,blocked);
 if(direct!==path||!roads||path.length<2)return direct;
 const end=path.at(-1),start=path.at(-2);
 const edges=new Map(),key=(x,z)=>Math.round(x*2)+','+Math.round(z*2);
 let seed=null,nearest=12;
 for(const c of roads){
   if(c.circle||c.link||/^(motorway|trunk)|_link$/.test(c.h)||c.x0>end.x+350||c.x1<end.x-350||c.z0>end.z+350||c.z1<end.z-350)continue;
   const f=c.f;
   for(let i=0;i<f.n;i++){
     const x=f.pts[i*2],z=f.pts[i*2+1],j=i+c.sign;
     if(Math.abs(x-end.x)>350||Math.abs(z-end.z)>350||c.y0+(f.ys?.[i]||0)>2)continue;
     const id=key(x,z),dist=Math.hypot(x-(end.nodeX??end.x),z-(end.nodeZ??end.z));
     if(dist<nearest){seed=id;nearest=dist}
     if(j<0||j>=f.n)continue;
     const X=f.pts[j*2],Z=f.pts[j*2+1],y=c.y0+(f.ys?.[j]||0)+.02;
     if(y>2)continue;
     const off=(c.hw-.6-c.laneW/2)*c.sign*f.m[j];
     if(!edges.has(id))edges.set(id,[]);
     edges.get(id).push({id:key(X,Z),x:X+f.nx[j]*off,z:Z+f.nz[j]*off,y,h:c.h,ff:c.ff,ln:1,lw:c.laneW,name:c.name});
   }
 }
 if(!seed||end.y>2)return path;
 const seen=new Set([seed]),queue=[{id:seed,a:start,b:end,extra:[]}];
 for(let i=0;i<queue.length&&i<80;i++){
   const {id,a,b,extra}=queue[i];
   for(const q of edges.get(id)||[]){
     const dx=q.x-b.x,dz=q.z-b.z,len=Math.hypot(dx,dz);
     if(seen.has(q.id)||len<.1||b.s+len-end.s>400||
       dx*(b.x-a.x)+dz*(b.z-a.z)<-.45*len*Math.hypot(b.x-a.x,b.z-a.z))continue;
     seen.add(q.id);
     const p={...q,s:b.s+len},segment=[{...q,x:b.x,y:b.y,z:b.z,s:b.s},p];
     const pull=curbPath(segment,blocked);
     if(pull!==segment)return path.concat(extra,pull.slice(1));
     queue.push({id:q.id,a:b,b:p,extra:[...extra,p]});
   }
 }
 return path;
}
