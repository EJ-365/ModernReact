import SunCalc from 'suncalc';
export function moonAt(ms,lat=29.7604,lon=-95.3698){
 const date=new Date(ms),{altitude,azimuth,distance}=SunCalc.getMoonPosition(date,lat,lon);
 const cos=Math.cos(altitude);
 return {x:-cos*Math.sin(azimuth),y:Math.sin(altitude),z:cos*Math.cos(azimuth),
   size:3474.8/distance,phase:SunCalc.getMoonIllumination(date).phase};
}
