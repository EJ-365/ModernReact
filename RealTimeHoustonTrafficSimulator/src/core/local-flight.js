// Local legs keep the original departure even after an intermediate stop.
export function legPlan(s,target,airport){
 if(!target||![target.x,target.z].every(Number.isFinite))return null;
 if(s.wx||!['free','tour'].includes(s.mode)||s.kind!=='plane')return null;
 if(['taxi','rollout','roll'].includes(s.phase))return null;
 const heli=s.planeStyle==='heli',ground=['parked','heliParked'].includes(s.phase);
 const distance=Math.hypot(s.p.x-target.x,s.p.z-target.z);
 if(ground&&distance<30)return null;
 if(ground)return {origin:{x:s.p.x,z:s.p.z,n:s.dest?.n},dep:s.rw?.code||s.landApt,arr:airport,home:s.localHome};
 return {mode:'tour',dest:target,destTz:null,landApt:airport,trip0:distance,remain:distance,
   phase:heli?(s.p.y<70?'heliLift':'heliCruise'):(s.p.y<150?'climb':'cruise'),
   rw:null,taxi:null,landNow:false,heliPad:null,heliLandNow:false,orbT:0,appT:0,flare:0,
   rollT:0,_ga:0,_raDone:{},_raFt:null,taxiChecked:false,icTitle:null,info:'Changing course'};
}

export function milestone(s){
 if(s.kind!=='plane')return 'Arrival';
 if(s.phase==='taxi')return 'Parking';
 if(s.phase==='rollout')return 'Rollout';
 if(s.planeStyle==='heli')return s.heliPad?.hover?'Hover':'Landing';
 if(s.phase==='orbit')return 'Orbit ends';
 if(s.phase==='toFaf'||s.phase==='final'||s.wx)return 'Landing';
 return 'Flyover';
}

// Bounded forecast at one-second intervals. Skip steady cruise on long legs.
export function rotorSeconds(s){
 const pad=s.heliPad||s.dest;
 if(!pad)return null;
 let d=Math.hypot(pad.x-s.p.x,pad.z-s.p.z),y=s.p.y,v=s.v,t=0;
 if(s.phase==='heliDown'&&s.holdFloor>1.5&&!pad.hover)return null;
 if(s.phase==='heliLift'){t=Math.max(0,(70-y)/5);d=Math.max(0,d-12*Math.min(9,t));y=Math.max(70,y);v=12}
 if(d>4000){
   const ramp=Math.max(0,(59-v)/3);
   const extra=Math.min(ramp,(d-4000)/59);
   t+=(d-4000)/59+extra*(59-v-1.5*extra)/59;
   v=Math.min(59,v+extra*3);d=4000;y=Math.min(300,y+t*6);
 }
 for(let i=0;i<180&&d>8&&s.phase!=='heliDown';i++){
   const land=d<1400,rate=land?2.2:3;
   const goal=land?Math.min(59,2.5+d*.08):59;
   v+=Math.max(-rate,Math.min(rate,goal-v));
   y+=land?Math.max(-6,Math.min(0,(Math.max(40,d*.18)-y)*.3)):Math.max(-6,Math.min(6,(300-y)*.25));
   d-=v;t++;
 }
 if(pad.hover)return t+Math.max(0,y-Math.max(40,s.holdFloor||0))/4;
 for(let i=0;i<200&&y>1.5;i++){y-=Math.max(.6,Math.min(4,(y-1.4)*.35));t++}
 return t;
}

// Predict the first entry into the same flyover radius used by the autopilot.
// Integrate turns and acceleration, then skip the straight cruise segment.
export function flyoverSeconds(s,jet){
 if(!s.dest)return null;
 let x=s.dest.x-s.p.x,z=s.dest.z-s.p.z,y=s.p.y,h=s.hd,v=s.v,phase=s.phase,t=0;
 const kt=.514444,cruise=(jet?220:110)*kt,entry=s.orbitR*1.35;
 for(let i=0;i<600;i++){
   const d=Math.hypot(x,z);
   if(phase==='roll'){
     v+=jet?4.5:2.2;
     if(v>=(jet?130:55)*kt)phase='climb';
   }else{
     if(phase==='climb'){y+=3.6;if(y>150)phase='cruise'}
     if(phase==='cruise'&&d<entry)return t;
     const speed=phase==='climb'?(jet?160:95)*kt:jet&&d<5000?150*kt:cruise;
     v+=Math.max(-1.4,Math.min(1.8,speed-v));
     if(phase==='cruise'){
       const da=Math.atan2(x,z)-h,turn=Math.atan2(Math.sin(da),Math.cos(da));
       const rate=d<5000?.085:.0524;
       h+=Math.max(-rate,Math.min(rate,turn*.6));
       if(d>5500&&Math.abs(turn)<.002&&v===cruise){
         const skip=Math.floor((d-5200)/v);
         t+=skip;x-=skip*v*Math.sin(h);z-=skip*v*Math.cos(h);
       }
     }
   }
   t++;x-=v*Math.sin(h);z-=v*Math.cos(h);
 }
 return null;
}
