// Both server and browser use the same position freshness checks.
export async function liveAirFeed(id,signal,edge=false,apiKey,pagesOnly=false,skipPages=false) {
  const local=id==='_houston';
  if(!local&&!/^[A-Z0-9]{2,8}$/.test(id))throw Error('Invalid callsign');
  const path=local?'lat/29.7604/lon/-95.3698/dist/75':'callsign/'+id;
  const sources=[
    ['ADSB.lol','https://api.adsb.lol/v2/'+path],
    ['airplanes.live','https://api.airplanes.live/v2/'+(local?'point/29.7604/-95.3698/75':path)],
    ['adsb.fi','https://opendata.adsb.fi/api/v2/'+path]
  ];
  if(pagesOnly)sources.splice(0,sources.length,['Pages','/api/flight/'+id]);
  else if(!edge&&!skipPages)sources.unshift(['Pages','/api/flight/'+id]);
  let empty=false;
  const health={};
  if(edge)sources.push(['AvioADSB','https://avioadsb.org/v1/'+(local?'point/29.7604/-95.3698/75':path)]);
  for(const [source,url] of sources){
    if(signal?.aborted)throw Error('Cancelled');
    const ctrl=new AbortController();
    const abort=()=>ctrl.abort();
    const timer=setTimeout(abort,source==='Pages'?6500:edge?1950:1600);
    signal?.addEventListener('abort',abort,{once:true});
    try{
      const res=await fetch(url,{signal:ctrl.signal,headers:{Accept:'application/json',...(source==='AvioADSB'&&apiKey?{'X-API-Key':apiKey}:{})},...(edge?{}:{cache:'no-store',credentials:'omit'})});
      health[source]=res.status;
      if(!res.ok)continue;
      const data=await res.json(),rows=data.ac??data.aircraft;
      const stamp=Number(data.now)*(data.now<1e11?1000:1),delay=(Date.now()-stamp)/1000;
      if(pagesOnly){
        if(!Array.isArray(rows)||!Number.isFinite(stamp))throw Error('Invalid Pages flight response');
        if(!Number.isFinite(delay)||delay< -10||delay>=120)return {ac:[],now:stamp,source:data.source||'ADS-B'};
        const ac=rows.filter(a=>{
          const age=a?.seen_pos??a?.seen;
          return Number.isFinite(age)&&age>=0&&age+Math.max(0,delay)<120&&
            Number.isFinite(a.lat)&&Number.isFinite(a.lon)&&Math.abs(a.lat)<=90&&Math.abs(a.lon)<=180&&
            String(a.flight||'').trim().toUpperCase().replace(/^([A-Z]{3})0+(?=\d)/,'$1')===id;
        });
        return {ac,now:stamp,source:data.source||'ADS-B'};
      }
      health[source]='invalid or stale';
      if(!Array.isArray(rows)||!Number.isFinite(delay)||delay< -10||delay>=120)continue;
      const ac=rows.filter(a=>{
        const age=a?.seen_pos??a?.seen;
        if(!Number.isFinite(age)||age<0||age+Math.max(0,delay)>=120||
          !Number.isFinite(a.lat)||!Number.isFinite(a.lon)||Math.abs(a.lat)>90||Math.abs(a.lon)>180)return false;
        if(local)return /^[a-f0-9]{6}$/i.test(a.hex)&&Math.abs(a.lat-29.7604)<1.3&&Math.abs(a.lon+95.3698)<1.55;
        return String(a.flight||'').trim().toUpperCase().replace(/^([A-Z]{3})0+(?=\d)/,'$1')===id;
      });
      health[source]='no match';
      if(ac.length)return {ac,now:stamp,source:source==='Pages'?data.source||'ADS-B':source};
      if(!local&&!rows.length){
        empty=true;
        if(source==='Pages')break;
      }
    }catch{health[source]=ctrl.signal.aborted?"timeout":"unavailable"}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
  }
  if(empty)return {ac:[],now:Date.now()};
  throw Object.assign(Error('No fresh ADS-B feed'),{health});
}
