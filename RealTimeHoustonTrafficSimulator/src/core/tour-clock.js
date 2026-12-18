// Ignore background suspensions. Keep real elapsed time even at 4–12 fps.
export function tourStep(elapsed,speed) {
  const seconds = Math.max(0,Math.min(.5,elapsed))*speed;
  return {seconds,steps:Math.max(1,Math.min(64,Math.ceil(seconds/.06)))};
}
export function wallSeconds(seconds,speed) {
  return seconds==null?null:Math.max(0,seconds)/Math.max(.5,speed);
}

// Forecast from current ground speed, flight phase and altitude. Skip the
// constant speed middle of long routes, integrate only changing phases.
export function arrivalSeconds({remaining,altitude,speed,phase,jet,fast,concorde,level}){
  const kt=.514444, ft=.3048;
  let left=Math.max(0,remaining),y=altitude,v=speed,t=0;
  if(phase==='roll'){
    const rotate=(jet?130:55)*kt;
    t=Math.max(0,(rotate-v)/(jet?4.5:2.2));left-=t*(rotate+v)/2;
    v=rotate;phase='climb';
  }
  const top=level*ft;
  for(let i=0;i<2500&&left>28000;i++){
    const descent=Math.max(0,y/ft-3000)*5.556+30000;
    const cruise=fast&&y>29000*ft?(concorde?1160:1150):jet?480:260;
    if(phase==='climb'&&(y>top-100*ft||left<descent&&y>600))phase='cruise';
    const down=left<descent&&phase==='cruise';
    const target=(phase==='climb'?(y>3000 ? .8*cruise:jet?250:160):down?Math.max(250,Math.min(cruise,250+(left-30000)/400)):cruise)*kt;
    const desired=down?Math.min(top,(3000+Math.max(0,left-30000)/5.556)*ft):top;
    if(!down&&phase==='cruise'&&Math.abs(v-target)<.1&&Math.abs(y-top)<1&&left>descent+5000){
      t+=(left-descent-2000)/target;left=descent+2000;
    }
    const step=Math.min(5,(left-28000)/Math.max(1,v));
    if(step<.01)break;
    const next=v+Math.max(-1.4*step,Math.min(1.8*step,target-v));
    y+=step*Math.max(y>900?-11:-5,Math.min(y>300?12.5:3.6,(desired-y)*.1));
    t+=step;left-=step*(v+next)/2;v=next;
  }
  return t+Math.max(0,left)/(jet?94:58);
}
