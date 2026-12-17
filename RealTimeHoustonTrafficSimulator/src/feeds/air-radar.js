// Public Houston point request only. No device coordinates are sent.
export async function fetchHoustonAir(){
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10);
  const key='hou-air-quota-v1';
  let rate={};
  try{rate=JSON.parse(localStorage.getItem(key)||'{}')}catch{}
  if(rate.day!==day)rate={day,count:0,at:0};
  if(rate.count>=98||now-rate.at<11000)throw Error('Waiting for next feed window');
  rate.count++;rate.at=now;
  try{localStorage.setItem(key,JSON.stringify(rate))}catch{}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
  try{
    const r=await fetch('https://avioadsb.org/v1/point/29.7604/-95.3698/75',{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!r.ok)throw Error('AvioADSB '+r.status);
    return await r.json();
  }finally{clearTimeout(timer)}
}

