// Project onto segments, not intersections. A long block can have no vertex near home.
export function nearbyStarts(C,x,z,radius=150,count=8){
 const hits=[];
 for(const c of C){
  if(c.link||/^(motorway|trunk)|_link$/.test(c.h||'')||
     x<c.x0-radius||x>c.x1+radius||z<c.z0-radius||z>c.z1+radius)continue;
  const f=c.f,p=f.pts;
  let best=null;
  for(let j=1;j<f.n;j++){
   const i=2*j-2,dx=p[i+2]-p[i],dz=p[i+3]-p[i+1],len=dx*dx+dz*dz;
   if(!len)continue;
   const t=Math.max(0,Math.min(1,((x-p[i])*dx+(z-p[i+1])*dz)/len));
   const px=p[i]+dx*t,pz=p[i+1]+dz*t,d=Math.hypot(x-px,z-pz);
   if(d>radius||best&&d>=best.d)continue;
   const forward=c.sign>0;
   best={c,i:forward?j-1:j,d,px,pz,t:forward?t:1-t,
    hd:Math.atan2(dx*c.sign,dz*c.sign),score:d+(/^(primary|secondary)$/.test(c.h)?18:0)};
  }
  if(best)hits.push(best);
 }
 return hits.sort((a,b)=>a.score-b.score).slice(0,count);
}

export function trimStart(path,a){
 if(a.t==null||path.length<2)return path;
 const p=path[0],q=path[1];
 if(a.t>.999&&path.length>2)path.shift();
 else for(const key of ['x','y','z','nodeX','nodeZ'])p[key]+=(q[key]-p[key])*a.t;
 return path;
}

// A short simulated driveway blends into the first lane. Never draw a long
// straight connection across blocks if the residential network is incomplete.
export function pullOut(path,origin){
 const p=path[0],q=path[1],d=Math.hypot(p.x-origin.x,p.z-origin.z);
 if(d<.15||d>45||!q||/^(motorway|trunk)|_link$/.test(p.h))return path;
 const len=Math.hypot(q.x-p.x,q.z-p.z)||1,k=Math.min(d*.35,6)/len;
 const cx=p.x-(q.x-p.x)*k,cz=p.z-(q.z-p.z)*k;
 const prefix=[];
 for(let i=0;i<8;i++){
  const t=i/8,u=1-t;
  prefix.push({...p,x:u*u*origin.x+2*u*t*cx+t*t*p.x,z:u*u*origin.z+2*u*t*cz+t*t*p.z,
   ff:8,ln:1,ref:'',name:'Pulling out',departure:true});
 }
 const out=prefix.concat(path);
 let s=0;
 for(let i=0;i<out.length;i++){
  if(i)s+=Math.hypot(out[i].x-out[i-1].x,out[i].z-out[i-1].z);
  out[i].s=s;
 }
 return out;
}

// A low-speed simulated driveway. Try a straight path first, then short
// doglegs around mapped structures. Keep the initial GPS point, even indoors.
export function driveway(from,to,blocked=()=>false){
 const dx=to.x-from.x,dz=to.z-from.z,d=Math.hypot(dx,dz);
 if(!Number.isFinite(d)||d>320)return null;
 if(d<.2)return [to];
 const clear=(a,b,first)=>{
  const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/2);
  for(let i=1;i<n;i++){
   if(first&&i<3)continue;
   if(blocked(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
  }
  return true;
 };
 if(clear(from,to,true))return [to];
 for(const side of [10,-10,22,-22,38,-38,60,-60]){
  for(const t of [.5,.25,.75]){
   const mid={x:from.x+t*dx-side*dz/d,z:from.z+t*dz+side*dx/d};
   if(!blocked(mid.x,mid.z)&&clear(from,mid,true)&&clear(mid,to,false))return [mid,to];
  }
 }
 return null;
}
export function joinStreet(path,from,blocked){
 const p=path[0],d=Math.hypot(p.x-from.x,p.z-from.z);
 if(d<.15)return path;
 const legs=driveway(from,p,blocked);
 if(!legs)return null;
 if(d<=45&&legs.length===1)return pullOut(path,from);
 const prefix=[from,...legs.slice(0,-1)].map(pt=>({...p,x:pt.x,z:pt.z,y:.27,ff:8,ln:1,ref:'',name:'Pulling out',departure:true}));
 const out=prefix.concat(path);
 let s=0;
 for(let i=0;i<out.length;i++){
  if(i)s+=Math.hypot(out[i].x-out[i-1].x,out[i].z-out[i-1].z);
  out[i].s=s;
 }
 return out;
}
export function advanceApproach(S,dt){
 const q=S.approach?.[0];
 if(!q)return;
 const dx=q.x-S.p.x,dz=q.z-S.p.z,d=Math.hypot(dx,dz);
 S.hd=Math.atan2(dx,dz);
 S.v=Math.min(S.v+dt*1.45,3.4,Math.sqrt(3*d));
 const move=Math.min(d,S.v*dt);
 if(d>.001){S.p.x+=dx*move/d;S.p.z+=dz*move/d;S.odo+=move}
 if(d-move<.05){S.approach.shift();if(!S.approach.length)S.v=0}
}
