export function houstonDay(date){
  const zone='America/Chicago';
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'numeric',day:'numeric'}).formatToParts(date).map(x=>[x.type,+x.value]));
  const midnight=Date.UTC(p.year,p.month-1,p.day);
  const hour=+new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',hourCycle:'h23'}).format(midnight+18*3600000);
  return {doy:(midnight-Date.UTC(p.year,0,0))/864e5,off:hour-18};
}
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
export function twilight(el,cloud,rain){
  return smooth((el+.105)/.095)*smooth((.26-el)/.23)*(1-cloud*cloud)*(1-rain);
}
export function facingSun(x,z,east,south){
  const dot=(x*east+z*south)/Math.max(1,Math.hypot(x,z));
  return smooth((dot+.1)/1.1);
}
