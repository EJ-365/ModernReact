import {liveAirFeed} from '../../../src/feeds/live-air.js';
export async function onRequestGet({params,env,request,waitUntil}){
  if(params.id!=='_houston'&&!/^[A-Z0-9]{2,8}$/.test(params.id))return new Response(null,{status:400});
  /* one upstream lookup per callsign every 8 s for all visitors keeps the free feeds from rate-limiting the site */
  const key=new Request(new URL('/api/flight/'+params.id,request.url).toString()),hit=await caches.default.match(key);
  /* honour the 8 s life ourselves: a stale cached fix is rejected by the client's freshness check */
  if(hit&&Date.now()-Number(hit.headers.get('X-HTS-At'))<8000)return hit;
  try{
    const data=await liveAirFeed(params.id,undefined,true,env?.AVIOADSB_KEY);
    const res=Response.json(data,{headers:{'Cache-Control':'public, max-age=8','X-HTS-At':String(Date.now())}});
    waitUntil(caches.default.put(key,res.clone()));
    return res;
  }catch(error){
    /* every ADS-B Exchange-style feed refused this shared Cloudflare address: fall back to OpenSky's open state vectors */
    if(params.id!=='_houston'){
      try{
        const data=await openSky(params.id,request,waitUntil);
        const res=Response.json(data,{headers:{'Cache-Control':'public, max-age=8','X-HTS-At':String(Date.now())}});
        waitUntil(caches.default.put(key,res.clone()));
        return res;
      }catch{}
    }
    return Response.json({error:'No fresh ADS-B feed',providers:error.health},{status:503,headers:{'Cache-Control':'no-store'}})}
}

/* One worldwide OpenSky snapshot is shared by every callsign lookup for 20 s (anonymous use is limited per day). */
async function openSky(id,request,waitUntil){
  const key=new Request(new URL('/api/flight/_opensky',request.url).toString());
  let hit=await caches.default.match(key);
  if(!hit||Date.now()-Number(hit.headers.get('X-HTS-At'))>20000){
    const up=await fetch('https://opensky-network.org/api/states/all',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(9000)});
    if(!up.ok)throw Error('OpenSky '+up.status);
    hit=new Response(up.body,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=20','X-HTS-At':String(Date.now())}});
    waitUntil(caches.default.put(key,hit.clone()));
  }
  const data=await hit.json(),now=data.time*1000;
  const ac=(data.states||[]).filter(s=>String(s[1]||'').trim().replace(/^([A-Z]{3})0+(?=\d)/,'$1')===id&&Number.isFinite(s[5])&&Number.isFinite(s[6])&&Number.isFinite(s[3]))
    .map(s=>({hex:s[0],flight:s[1],lat:s[6],lon:s[5],alt_baro:s[8]?'ground':Number.isFinite(s[7])?Math.round(s[7]*3.28084/25)*25:undefined,gs:Number.isFinite(s[9])?s[9]*1.94384:undefined,track:s[10],seen_pos:Math.max(0,data.time-s[3]),seen:Math.max(0,data.time-s[4])}));
  return {ac,now,source:'OpenSky Network'};
}
