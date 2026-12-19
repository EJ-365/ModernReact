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

// Route vertices start in the median lane. Resolve the actual travel lane
// once before sampling so position and heading use the same world path.
export function followLane(path){
  const result=[];
  for(const p of path){
    const span=((p.ln||1)-1)*(p.lw||3.5);
    const q={...p,x:p.x+(p.lx||0)*span,z:p.z+(p.lz||0)*span};
    const a=result.at(-1);
    // Separate OSM ways can end on different lane centers at the same node.
    if(a && p.nodeX!=null && a.nodeX!=null &&
       Math.hypot(p.nodeX-a.nodeX,p.nodeZ-a.nodeZ)<1.6 &&
       (a.lx*p.lx+a.lz*p.lz)>.78){
      q.x=(q.x+a.x)/2;q.z=(q.z+a.z)/2;
      result.pop();
    }
    result.push(q);
  }
  if(result.length<2)return path;
  let s=0;
  for(let i=0;i<result.length;i++){
    const p=result[i],a=result[i-1];
    if(a)s+=Math.hypot(p.x-a.x,p.z-a.z);
    p.s=s;
  }
  return result;
}

// Continuous camera motion in vehicle coordinates. No timed jumps between shots.
export function droneFrame(t,steady,car,length,yaw,out){
  const scale=car?1:Math.max(8,Math.min(80,length));
  // Continuous 60-second reveal: trail, track alongside, rise wide, descend.
  const phase=t*Math.PI/30,wide=.5-.5*Math.cos(phase);
  const angle=yaw+Math.PI+(steady?0:phase-.26*Math.sin(phase*2));
  const radius=scale*(car?(steady?13:20+33*wide):(steady?1.38:1.32+.98*wide));
  out.x=Math.sin(angle)*radius;
  out.z=Math.cos(angle)*radius;
  out.y=scale*(car?(steady?9:12+38*wide+.9*Math.sin(phase*3)):(steady?.38:.45+.82*wide));
  return out;
}
