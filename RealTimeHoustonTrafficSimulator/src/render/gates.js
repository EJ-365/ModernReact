// Use the nearest wall rather than the centroid of a long, concave terminal.
export function wallPoint(r,x,z){
 let d2=Infinity,px,pz;
 for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
  const dx=r[i]-r[j],dz=r[i+1]-r[j+1];
  const t=Math.max(0,Math.min(1,((x-r[j])*dx+(z-r[j+1])*dz)/(dx*dx+dz*dz||1)));
  const a=r[j]+dx*t,b=r[j+1]+dz*t,v=(a-x)**2+(b-z)**2;
  if(v<d2){d2=v;px=a;pz=b}
 }
 return {x:px,z:pz,d:Math.sqrt(d2)};
}
export function gatePoses(data){
 const result=[];
 for(const s of [...(data.stands||[])].sort((a,b)=>b.length-a.length)){
  const x=s.at(-2),z=s.at(-1);
  let wall=null;
  for(const t of data.terminals){
   const w=wallPoint(t.r,x,z);
   if(!wall||w.d<wall.d)wall=w;
  }
  if(!wall||wall.d>145||wall.d<4)continue;
  let dx=x-s[0],dz=z-s[1],L=Math.hypot(dx,dz);
  if(L<1||(dx*(wall.x-x)+dz*(wall.z-z))<.3*L*wall.d){
    dx=wall.x-x;dz=wall.z-z;L=wall.d;
  }
  const shift=Math.max(0,23-wall.d);
  const a=x-shift*dx/L,b=z-shift*dz/L;
  if(result.some(q=>(a-q.x)**2+(b-q.z)**2<40**2))continue;
  const room=Math.min(...data.terminals.map(t=>wallPoint(t.r,a,b).d));
  if(room<20)continue;
  result.push({x:a,z:b,hd:Math.atan2(dx,dz),room});
 }
 return result;
}
export function aircraftHeight(template,scale){
 return .215+(template.userData?.gearDrop||5.25)*scale;
}
