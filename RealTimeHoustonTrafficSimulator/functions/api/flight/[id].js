import {liveAirFeed} from '../../../src/feeds/live-air.js';
export async function onRequestGet({params,env}){
  if(params.id!=='_houston'&&!/^[A-Z0-9]{2,8}$/.test(params.id))return new Response(null,{status:400});
  try{
    const data=await liveAirFeed(params.id,undefined,true,env?.AVIOADSB_KEY);
    return Response.json(data,{headers:{'Cache-Control':'public, max-age=8'}});
  }catch(error){return Response.json({error:'No fresh ADS-B feed',providers:error.health},{status:503,headers:{'Cache-Control':'no-store'}})}
}
