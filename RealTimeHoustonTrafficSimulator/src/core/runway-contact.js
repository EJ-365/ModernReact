export function runwayPoint(p,rw){
 const x=p.x-rw.tx,z=p.z-rw.tz,u=Math.sin(rw.hd),v=Math.cos(rw.hd);
 const along=x*u+z*v,lateral=x*v-z*u;
 const width=Number.isFinite(rw.width)&&rw.width>0?rw.width:45;
 return {along,lateral,remaining:rw.len-along,on:along>=0&&along<=rw.len&&Math.abs(lateral)<=width*.5};
}
export function touchdownFraction(y,vy,dt){
 return vy<0?Math.max(0,Math.min(dt,(y-1.4)/-vy)):dt;
}
export function brakingDistance(v,decel,dt){
 const seconds=decel>0?Math.min(v/decel,dt):dt;
 return Math.max(0,v*seconds-.5*decel*seconds*seconds);
}
