// Estimate direction across a short stretch of route, ignoring duplicate vertices.
function sample(path,i,s,axis){
  while(i>0 && path[i].s>s)i--;
  while(i<path.length-2 && path[i+1].s<s)i++;
  const a=path[i],b=path[i+1],t=Math.max(0,Math.min(1,(s-a.s)/(b.s-a.s||1)));
  return a[axis]+(b[axis]-a[axis])*t;
}
export function tourHeading(path,i,s,speed,current,dt){
  const span=(path[i].k||1)*Math.min(8,2.5+speed*.18);
  const dx=sample(path,i,s+span,'x')-sample(path,i,s-span,'x');
  const dz=sample(path,i,s+span,'z')-sample(path,i,s-span,'z');
  if(dx*dx+dz*dz<1e-8||speed<.05||dt<=0)return current;
  const error=Math.atan2(dx,dz)-current;
  const turn=Math.atan2(Math.sin(error),Math.cos(error));
  const cap=Math.min(.155,dt*Math.min(2.2,13/Math.max(1,speed)));
  return current+Math.max(-cap,Math.min(cap,turn*(1-Math.exp(-10*dt))));
}
export function laneMotion(prev,target,speed,rate,dt){
  const step=Math.min(rate,Math.max(0,speed)*.105)*dt;
  return prev+Math.max(-step,Math.min(step,target-prev));
}
export function laneHeading(previous,delta,speed,dt){
  const desired=speed>.15?Math.max(-.105,Math.min(.105,Math.atan2(-delta,Math.max(.001,speed*dt)))):0;
  return previous+(desired-previous)*(1-Math.exp(-6*dt));
}
// The car drone stays behind the car. Aircraft keep their cinematic cuts.
export const carDroneShot=['Steady follow',13,9,0,0,51];
