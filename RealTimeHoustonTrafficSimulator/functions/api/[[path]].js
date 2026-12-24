/* Cloudflare Pages twin of the netlify.toml /api/* rewrites. Without it every /api/* call on Pages fell through to
   the app HTML, so news, TranStar, NWS alerts, Census/Nominatim geocoding and the OpenSky/ADS-B fallbacks were dead.
   Responses are cached at the edge for a few seconds so many visitors share one upstream request. */
import {fetchNews} from '../../netlify/functions/news.mjs';
const UP={
  airplanes:['https://api.airplanes.live',8],adsbfi:['https://opendata.adsb.fi',8],adsblol:['https://api.adsb.lol',8],
  opensky:['https://opensky-network.org',10],adsbdb:['https://api.adsbdb.com',86400],hexdb:['https://hexdb.io',86400],
  transtar:['https://traffic.houstontranstar.org',60],openmeteo:['https://api.open-meteo.com',300],
  census:['https://geocoding.geo.census.gov',86400],nominatim:['https://nominatim.openstreetmap.org',86400],
  photon:['https://photon.komoot.io',86400],nws:['https://api.weather.gov',60],nhc:['https://www.nhc.noaa.gov',300],
  spc:['https://mapservices.weather.noaa.gov',120]
};
const CORS={'Access-Control-Allow-Origin':'*'};
const json=(body,status,ttl=0)=>Response.json(body,{status,headers:{...CORS,'Cache-Control':ttl?'public, max-age='+ttl:'no-store'}});
export async function onRequest({request,params,waitUntil}){
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...CORS,'Access-Control-Allow-Methods':'GET,OPTIONS','Access-Control-Allow-Headers':'Content-Type, Accept'}});
  if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'method_not_allowed'},405);
  const parts=[].concat(params.path||[]),head=parts[0]||'',url=new URL(request.url);
  if(head==='news'){
    try{return json({articles:await fetchNews(String(url.searchParams.get('city')||'Houston').slice(0,80))},200,300)}
    catch(e){return json({error:'news_unavailable'},502)}
  }
  if(head==='tomtom')return json({error:'tomtom_disabled',hint:'Free TranStar / modeled traffic only.'},503);
  const up=UP[head];
  if(!up)return json({error:'unknown_api'},404);
  const target=up[0]+'/'+parts.slice(1).map(encodeURIComponent).join('/')+url.search;
  const cache=caches.default,key=new Request(target);
  const hit=await cache.match(key);
  if(hit&&Date.now()-Number(hit.headers.get('X-HTS-At'))<up[1]*1000)return hit;
  const headers={Accept:request.headers.get('Accept')||'application/json,*/*','User-Agent':'HoustonTrafficSimulator/1.0 (edu; github.com/EJ-365/ModernReact)'};
  if(head==='nws')headers.Accept='application/geo+json';
  try{
    const r=await fetch(target,{headers,cf:{cacheTtl:up[1],cacheEverything:true}});
    const res=new Response(r.body,{status:r.status,headers:{...CORS,'Content-Type':r.headers.get('Content-Type')||'application/json','Cache-Control':r.ok?'public, max-age='+up[1]:'no-store','X-HTS-At':String(Date.now())}});
    if(r.ok)waitUntil(cache.put(key,res.clone()));
    return res;
  }catch(e){return json({error:'proxy_failed'},502)}
}
