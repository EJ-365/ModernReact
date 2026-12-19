// World coordinates in metres. Keep traffic continuous through the old
// 90 m cutoff and narrow the search gradually before switching to cruise.
export function flightTraffic(tour,fps,lowGpu){
 const s=tour?.active?tour.state:null;
 if(s?.kind!=='plane'||!s.p)return null;
 const altitude=Math.max(0,s.p.y);
 const fade=Math.min(1,Math.max(0,(1800-altitude)/450));
 const simple=altitude>230;
 const radius=(lowGpu||fps<30?1500:2100)*Math.sqrt(fade);
 const ahead=Math.min(550,Math.max(0,altitude*.55),radius*.35);
 return {altitude,simple,radius,visible:fade>0,
  x:s.p.x+Math.sin(s.hd||0)*ahead,z:s.p.z+Math.cos(s.hd||0)*ahead,
  scale:1+Math.min(.32,Math.max(0,altitude-230)/2300)};
}
