export async function onRequestGet({params}){
  if(!/^[A-Z0-9]{2,8}$/.test(params.id))return new Response(null,{status:400});
  const res=await fetch('https://api.adsb.lol/v2/callsign/'+params.id,{headers:{Accept:'application/json'}});
  if(!res.ok)return new Response(null,{status:502});
  const {now,ac}=await res.json();
  return Response.json({now,ac},{headers:{'Cache-Control':'public, max-age=10'}});
}
