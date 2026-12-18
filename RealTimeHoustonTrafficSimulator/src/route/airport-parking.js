// The source data is in Houston map metres. Match by airport polygon, not proximity alone.
function inside(r,x,z){
 let hit=false;
 for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)
  if((r[i+1]>z)!==(r[j+1]>z)&&x<(r[j]-r[i])*(z-r[i+1])/(r[j+1]-r[i+1])+r[i])hit=!hit;
 return hit;
}
function distance(r,x,z,closed=false){
 let d=Infinity;
 for(let i=closed?0:2,j=closed?r.length-2:0;i<r.length;j=i,i+=2){
  const u=r[i]-r[j],v=r[i+1]-r[j+1],a=x-r[j],b=z-r[j+1];
  const t=Math.min(1,Math.max(0,(a*u+b*v)/(u*u+v*v||1)));
  d=Math.min(d,(a-t*u)**2+(b-t*v)**2);
 }
 return Math.sqrt(d);
}
export function fieldSpots(data,occupied){
 const out=[],structures=[...data.terminals,...data.hangars];
 function add(x,z,stand){
  const field=data.aerodromes.find(a=>inside(a.r,x,z));
  if(!field||!data.aprons.some(a=>inside(a.r,x,z)))return;
  if(data.runways.some(r=>distance(r.p,x,z)<r.w/2+24))return;
  if(structures.some(a=>inside(a.r,x,z)||distance(a.r,x,z,true)<(stand?17:10)))return;
  if(occupied.some(([u,v])=>Math.hypot(x-u,z-v)<(stand?44:32)))return;
  if(!stand&&data.taxiways.some(t=>distance(t.p,x,z)<t.w/2+8))return;
  out.push({x,z,stand,field});
 }
 for(const s of data.stands||[])add(s.at(-2),s.at(-1),true);
 for(const {r} of data.aprons){
  let x=0,z=0;
  for(let i=0;i<r.length;i+=2){x+=r[i];z+=r[i+1]}
  x*=2/r.length;z*=2/r.length;
  const before=out.length;
  add(x,z,false);
  for(let i=0;i<r.length&&out.length===before;i+=2)add((x+r[i])/2,(z+r[i+1])/2,false);
 }
 return out;
}
export function fieldCandidates(spots,x,z,code,jet){
 const airport=spots.find(s=>s.field.iata===code||s.field.icao===code)?.field||
   spots.find(s=>inside(s.field.r,x,z))?.field;
 return spots.filter(s=>s.field===airport&&Math.hypot(s.x-x,s.z-z)<6500)
  .map(s=>[Math.hypot(s.x-x,s.z-z)+(s.stand===jet?0:8000),s])
  .sort((a,b)=>a[0]-b[0]).slice(0,6);
}
