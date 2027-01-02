// Durations in seconds. Timestamps in milliseconds.
export function activeSeconds(distance,pace,speed,cycling){
 if(!(pace>0)||!(distance>0))return 0;
 if(!cycling)return distance/pace;
 const a=pace>=speed?1.65:-3;
 const t=(pace-speed)/a, ramp=t*(speed+pace)/2;
 return distance<ramp?2*distance/(speed+Math.sqrt(Math.max(0,speed*speed+2*a*distance))):t+(distance-ramp)/pace;
}
export function milesBetween(lat,lon,airport){
 if(!airport||![lat,lon,airport.lat,airport.lng].every(Number.isFinite))return null;
 const rad=Math.PI/180;
 const q=Math.sin((lat-airport.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(airport.lat*rad)*Math.sin((lon-airport.lng)*rad/2)**2;
 return 7917.52*Math.asin(Math.min(1,Math.sqrt(q)));
}
export function aircraftArrival({now,actual,expected,distance,knots,scheduled}){
 if(actual>0&&actual<=now)return {time:actual,label:'Landed',landed:true};
 if(expected>now)return {time:expected,label:scheduled?'Scheduled':'Feed ETA'};
 if(Number.isFinite(distance)&&distance>0&&knots>15&&knots<1500){
   return {time:now+Math.round(3600000*distance/(knots*1.15078)),label:'Speed estimate'};
 }
 return {time:null,label:expected?'Awaiting update':'ETA unavailable'};
}
