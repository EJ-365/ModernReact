// Providers report either Unix seconds or milliseconds, and position age in seconds.
export function positionTime(stamp,age=0,now=Date.now()){
  if(!(stamp>0)||!Number.isFinite(+age)||age<0)return 0;
  const time=(stamp>1e11?+stamp:stamp*1000)-age*1000;
  return time<=now+10000 && time>now-120000 ? Math.min(time,now) : 0;
}

// Estimate only low, directional movements. A route lookup takes precedence.
export function terminalMovement(lat,lon,feet,rate,track,fields){
  if(![lat,lon,feet,rate,track].every(Number.isFinite)||feet<0||feet>8500||Math.abs(rate)<240)return null;
  let best=null, distance=18;
  for(const a of fields){
    const dx=(lon-a.lng)*60,dy=(lat-a.lat)*69;
    const d=Math.hypot(dx,dy), rad=track*Math.PI/180;
    const along=(dx*Math.sin(rad)+dy*Math.cos(rad))*Math.sign(rate);
    if(d<distance && (d<1.5||along>.66*d)){
      best={apt:a.code,kind:rate>0?'departures':'arrivals'};distance=d;
    }
  }
  return best;
}

// A track is a reported position plus limited, explicitly estimated motion.
export function projectFix(lat,lon,knots,heading,age,ground){
  const dt=Math.max(0,Math.min(age,ground?12:65));
  const d=dt*knots/216000, theta=heading*Math.PI/180;
  return [lat+d*Math.cos(theta),lon+d*Math.sin(theta)/Math.max(.2,Math.cos(lat*Math.PI/180))];
}
