// Optional operator-supplied, dated movements only. No recurrence guessing.
// Each movement contains a public source URL and ordered [ISO timestamp,lat,lon]
// samples along the Sugar Land corridor. Blank inventory means no movements.
export const sugarLandMovements=[];
export function freightAt(movements,now,project){
 for(const {source,samples} of movements){
   if(!/^https:\/\//.test(source)||!Array.isArray(samples)||samples.length<2)continue;
   const path=[];
   for(const [stamp,lat,lon] of samples){
     const at=Date.parse(stamp);
     if(!Number.isFinite(at)||!/(Z|[+-]\d\d:\d\d)$/.test(stamp)||!(lat>29.52&&lat<29.72&&lon>-95.75&&lon< -95.5))break;
     const p=project(lat,lon),prev=path.at(-1);
     const distance=prev?Math.hypot(p.x-prev.x,p.z-prev.z):0;
     if(prev&&(at<=prev.at||distance>(at-prev.at)*.035))break;
     path.push({x:p.x,z:p.z,d:(prev?.d||0)+distance,at});
   }
   if(path.length!==samples.length||now<path[0].at||now>path.at(-1).at)continue;
   const i=path.findIndex(p=>p.at>now);
   if(i<1)continue;
   const a=path[i-1],b=path[i];
   return {path,d:a.d+(b.d-a.d)*(now-a.at)/(b.at-a.at)};
 }
 return null;
}
