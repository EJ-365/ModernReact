import SunCalc from 'suncalc';
export function moonAt(ms,lat=29.7604,lon=-95.3698){
 const date=new Date(ms),{altitude,azimuth,distance,parallacticAngle}=SunCalc.getMoonPosition(date,lat,lon);
 // Observer parallax, especially significant at moonrise. SunCalc
 // supplies geocentric angles with atmospheric refraction already applied.
 const light=SunCalc.getMoonIllumination(date);
 const apparent=altitude-Math.asin(6371/distance)*Math.cos(altitude);
 const cos=Math.cos(apparent);
 return {x:-cos*Math.sin(azimuth),y:Math.sin(apparent),z:cos*Math.cos(azimuth),
   size:3474.8/distance,phase:light.phase,fraction:light.fraction,
   rotation:light.angle-parallacticAngle+(light.phase<.5?Math.PI/2:-Math.PI/2)};
}
