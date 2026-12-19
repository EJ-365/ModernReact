// Choose a pull-off behind the last junction. Points follow the outer lane.
export function curbPath(path,blocked=()=>false){
 const end=path.at(-1);
 if(!end)return path;
 for(let i=path.length-1;i>0;i--){
  const b=path[i],a=path[i-1];
  if(end.s-b.s>350)break;
  if(a.circle||a.departure||a.y>2||/^(motorway|trunk)|_link$/.test(a.h))continue;
  const len=Math.hypot(b.x-a.x,b.z-a.z);
  if(len<6)continue;
  const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
  const side=Math.max(3.8,(a.lw||3.5)/2+2.35);
  for(let back=Math.min(10,len*.28);back<len-3&&back<80;back+=7){
   const x=b.x-dx*back-dz*side,z=b.z-dz*back+dx*side;
   if([-2.5,0,2.5].some(u=>blocked(x+dx*u,z+dz*u)))continue;
   const out=path.slice(0,i),span=Math.min(16,len-back);
   for(let j=0;j<=10;j++){
    const t=j/10,u=len-back-span*(1-t),v=side*t*t*(3-2*t);
    const p={...a,x:a.x+u*dx-v*dz,z:a.z+u*dz+v*dx,y:a.y+(b.y-a.y)*u/len,
      ff:6,ln:1,parking:true};
    const last=out.at(-1),d=Math.hypot(last.x-p.x,last.z-p.z);
    if(d>.02){p.s=last.s+d;out.push(p)}
   }
   return out;
  }
 }
 return path;
}
