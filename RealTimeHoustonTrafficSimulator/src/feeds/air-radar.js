// Share the anonymous daily allowance between local and worldwide tracking.
export async function fetchHoustonAir(id,signal){
  if(id&&!/^[A-Z0-9]{2,8}$/.test(id))throw Error('Invalid callsign');
  const key='hou-air-quota-v1',day=new Date().toISOString().slice(0,10);
  let rate;
  try{rate=JSON.parse(localStorage.getItem(key))}catch{}
  if(rate?.day!==day)rate={day,count:0,at:0};
  if(rate.count>=98||Date.now()<rate.until)throw Error('Quota');
  const wait=rate.at+11000-Date.now();
  if(wait>0){
    if(!id||signal?.aborted)throw Error('Busy');
    await new Promise(resolve=>setTimeout(resolve,wait+30));
    if(signal?.aborted)throw Error('Cancelled');
    return fetchHoustonAir(id,signal);
  }
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(rate))}catch{}};
  rate.count++;rate.at=Date.now();save();
  const ctrl=new AbortController(),abort=()=>ctrl.abort(),timer=setTimeout(abort,9000);
  signal?.addEventListener('abort',abort,{once:true});
  try{
    const path=id?'callsign/'+id:'point/29.7604/-95.3698/75';
    const r=await fetch('https://avioadsb.org/v1/'+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal,cache:'no-store'});
    if(r.status===429){rate.until=Date.now()+Math.max(60,Number(r.headers.get('Retry-After'))||60)*1000;save()}
    if(!r.ok)throw Error('AvioADSB '+r.status);
    const data=await r.json();
    if(!Number.isFinite(data.now)||!Array.isArray(data.ac??data.aircraft))throw Error('Invalid feed');
    return {ac:data.ac??data.aircraft,now:data.now,source:'AvioADSB'};
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
