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
  }catch(error){return Response.json({error:'No fresh ADS-B feed',providers:error.health},{status:503,headers:{'Cache-Control':'no-store'}})}
}
