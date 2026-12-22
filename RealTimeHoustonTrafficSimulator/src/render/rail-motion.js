import {roadFrame} from '../engine/runtime.js';
// Reuse the existing Rust cumulative-distance pass. Match GTFS station
// distances to the rendered path, including projection distortion.
export function railRoute(r,project){
 const path=r.path.map(([lat,lng,d])=>({...project(lat,lng),d}));
 const frame=roadFrame(path.flatMap(p=>[p.x,p.z]));
 let length=0;
 const points=path.map((p,i)=>{
   if(i)length+=Math.hypot(p.x-path[i-1].x,p.z-path[i-1].z);
   return {...p,d:frame?.cum[i]??length};
 });
 const stops=r.stops.map(([d,name])=>{
   let i=1;
   while(i<path.length-1&&path[i].d<d)i++;
   const t=Math.max(0,Math.min(1,(d-path[i-1].d)/(path[i].d-path[i-1].d||1)));
   return [points[i-1].d+(points[i].d-points[i-1].d)*t,name];
 });
 const times=Object.fromEntries(Object.entries(r.times).map(([day,list])=>[day,list.map(t=>smoothTrip(stops,t))]));
 return {...r,path:points,stops,times};
}
export function smoothTrip(stops,times){
 const out=[times[0]];
 for(let i=1;i<times.length;i++){
   const core=/downtown|preston|central st|main street square|bell stn|theater district|convention district|eado stadium/i;
   const limit=core.test(stops[i][1])||core.test(stops[i-1][1])?8.5:16.5;
   const length=stops[i][0]-stops[i-1][0];
   // distanceAt has two 14-second ramps and a 14-second intermediate dwell.
   out.push(Math.max(times[i],out[i-1]+(i===1?0:14)+Math.max(56,length/limit+14)));
 }
 return out;
}
// Time-lapse changes the service hour. Keep physical motion at 1x between seeks.
export function railClock(){
 let previous,wall,shown,day;
 return (requested,offset,now)=>{
   const dt=(now-wall)/1000;
   if(previous==null||day!==offset||dt<0||dt>5||Math.abs(requested-previous)>Math.max(2,dt*1200))shown=requested;
   else if(requested!==previous)shown=(shown+dt)%86400;
   previous=requested;day=offset;wall=now;
   return shown;
 };
}
