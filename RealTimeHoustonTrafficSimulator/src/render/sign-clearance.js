// Point-to-segment clearance includes wide roads and skewed crossings.
export function pavement(roads){
 const cells=new Map(),cell=(i,j)=>i*10000+j;
 for(const r of roads){
  const p=r.p;if(!p)continue;
  const radius=(r.w||7)/2+1.5;
  for(let i=2;i<p.length;i+=2){
   const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z;
   const seg={x,z,dx,dz,l:dx*dx+dz*dz||1,r2:radius*radius};
   for(let u=Math.floor((Math.min(x,p[i])-radius)/48);u<=Math.floor((Math.max(x,p[i])+radius)/48);u++)
    for(let v=Math.floor((Math.min(z,p[i+1])-radius)/48);v<=Math.floor((Math.max(z,p[i+1])+radius)/48);v++){
     const k=cell(u,v);let a=cells.get(k);if(!a)cells.set(k,a=[]);a.push(seg);
    }
  }
 }
 return (x,z)=>{
   const list=cells.get(cell(Math.floor(x/48),Math.floor(z/48)));
   if(list)for(const s of list){
    const a=x-s.x,b=z-s.z,t=Math.max(0,Math.min(1,(a*s.dx+b*s.dz)/s.l));
    if((a-t*s.dx)**2+(b-t*s.dz)**2<s.r2)return true;
   }
   return false;
 };
}
export function corner(u,width,blocked){
 const L=Math.hypot(u.ux,u.uz);if(!L)return null;
 const dx=u.ux/L,dz=u.uz/L;
 for(const back of [2.4,4,6,9,12,16])for(const side of [2.25,3.6,5]){
   const a=width/2+back,b=(u.r.w||7)/2+side;
   const x=u.x+dx*a+dz*b,z=u.z+dz*a-dx*b;
   if(!blocked(x,z))return {x,z};
 }
 return null;
}
// Walk back on the actual mainline instead of projecting the ramp tangent.
export function upstream(start,distance,nodes,key){
 let r=start;
 for(let j=0;j<24&&r;j++){
   const p=r.p;
   for(let i=p.length-2;i>=2;i-=2){
     const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],L=Math.hypot(dx,dz);
     if(!L)continue;
     if(distance<=L)return {x:p[i]-dx*distance/L,z:p[i+1]-dz*distance/L,ux:dx/L,uz:dz/L,w:r.w||12,deck:r.y>0?r.y*6.8:r.b?5.5:0};
     distance-=L;
   }
   const prev=(nodes.get(key(p[0],p[1]))||[]).filter(e=>e.end&&e.r!==r&&e.r.h==='motorway');
   r=(prev.find(e=>e.r.r===r.r)||prev[0])?.r;
 }
 return null;
}
