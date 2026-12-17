// HISD 2026–27 district calendar, regular semesters only (no summer session).
// https://resources.finalsite.net/images/v1779985043/houstonisdorg/zzicoti3a15hwowrjnzj/2026-2027DistrictCalendar.pdf
const houston=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
const off=new Set(['2026-09-07','2026-09-21','2026-10-09','2026-11-06','2027-01-18','2027-02-15','2027-03-26','2027-04-16']);
export function schoolDay(time){
  const date=houston.format(time);
  if(date<'2026-08-10'||date>'2027-05-28')return null;
  if(off.has(date)||date>='2026-11-23'&&date<='2026-11-27'||date>='2026-12-21'&&date<='2027-01-04'||date>='2027-03-08'&&date<='2027-03-12')return false;
  const day=new Date(date+'T12:00:00Z').getUTCDay();
  return day>0&&day<6;
}
export function eligibleRoad(h){
  return /^(primary|secondary|tertiary|residential|unclassified)$/.test(h);
}
