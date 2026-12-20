// Associate real scene objects with one directed lane at the correct height.
// Rebuild only when the set of incidents or active roads changes.
export function assignBlocks(points,nearby){
 const assigned=new Map();
 for(const p of points){
  let best=Infinity,hit;
  for(const c of nearby(p.x,p.z,25)){
   if(!c.active||c.circle||p.x<c.x0-24||p.x>c.x1+24||p.z<c.z0-24||p.z>c.z1+24)continue;
   const {pts,cum,ys}=c.f;
   for(let i=1;i<c.f.n;i++){
    const ax=pts[2*i-2],az=pts[2*i-1],dx=pts[2*i]-ax,dz=pts[2*i+1]-az,L=cum[i]-cum[i-1];
    if(!L||(dx*p.fx+dz*p.fz)*c.sign<.74*L)continue;
    const t=((p.x-ax)*dx+(p.z-az)*dz)/(L*L);
    if(t<-.001||t>1.001)continue;
    const y=c.y0+(ys?ys[i-1]*(1-t)+ys[i]*t:0);
    if(Math.abs(y-p.y)>2.5)continue;
    const side=((p.z-az)*dx-(p.x-ax)*dz)*c.sign/L;
    const lane=Math.round((c.hw-.6-side)/c.laneW-.5)||0;
    if(lane<0||lane>=c.nl)continue;
    const error=Math.abs(side-(c.hw-.6-(lane+.5)*c.laneW))+Math.abs(y-p.y);
    if(error>=best||error>2.4)continue;
    const u=cum[i-1]+t*L;
    best=error;hit={...p,c,lane,u:c.sign>0?u:c.L-u};
   }
  }
  if(hit){
   if(!assigned.has(hit.c))assigned.set(hit.c,[]);
   assigned.get(hit.c).push(hit);
  }
 }
 return assigned;
}
export function blockGap(c,li,u,len){
 let gap=Infinity;
 if(c.obstacles)for(const p of c.obstacles){
   if(p.lane===li&&p.u>u)gap=Math.min(gap,p.u-u-len*.5-p.radius);
 }
 return gap;
}
// A stationary queue is not a disabled vehicle. Never infer a breakdown
// from a stop at a signal, a merge, or a yield line.
export function isolated(car,lane,i){
 if(!car||car.v>.35||car.approach||car.c?.circle||car.entry)return false;
 if(car.c?.stops?.some(st=>st.u>=car.u-2&&st.u-car.u<26))return false;
 const next=lane[i+1];
 return !next||next.u-car.u>(next.len+car.len)*.5+21;
}
export function passTarget(lane,count,clear){
 for(const next of [lane+1,lane-1])if(next>=0&&next<count&&clear(next))return next;
 return lane;
}

// A stationary freeway tail can hide the vehicle blocking the lane.
// Leave normal stop-and-go traffic alone, including lines at ramp meters.
export function stalledQueue(lane,i){
 const tail=lane[i],c=tail?.c;
 if(!c||tail.v>.35||!(tail.stopTime>5)||tail.approach||tail.entry||c.circle)return null;
 if(isolated(tail,lane,i))return tail;
 if(c.h!=='motorway'&&c.h!=='trunk')return null;
 for(let j=i+1;j<lane.length&&j<=i+24;j++){
   const v=lane[j];
   if(v.v>.35||!(v.stopTime>=7)||v.approach||v.entry||v.mergeFor||v.u-tail.u>175)return null;
   if(c.stops?.some(st=>st.u>=tail.u-2&&st.u<v.u+30))return null;
   if(!isolated(v,lane,j))continue;
   if(v.nx?.circle||v.nx?.link&&c.L-v.u<22)return null;
   if(c.L-v.u<25&&v.nx?.lanes){
     const lead=v.nx.lanes[Math.min(v.li||0,v.nx.lanes.length-1)]?.[0];
     if(lead&&lead.u<25)return null;
   }
   return v;
 }
 return null;
}
