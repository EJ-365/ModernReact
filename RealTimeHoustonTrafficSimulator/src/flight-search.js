import {fetchHoustonAir} from './feeds/air-radar.js';
import {liveAirFeed} from './feeds/live-air.js';
// Only resolve exact identifiers. Never infer a carrier from a partial prefix.
const clean=value=>String(value??'').toUpperCase().replace(/[\s-]/g,'');
function key(value){
  if(/^\d+$/.test(clean(value)))return clean(value).replace(/^0+(?=\d)/,'');
  return clean(value).replace(/^([A-Z]{3}|[A-Z0-9]{2})0+(?=\d)/,'$1');
}
export function flightMatches(input,flights,airlines){
  const q=key(input);
  if(!/^(?:[A-Z0-9]{2,10}|\d)$/.test(q))return [];
  return flights.filter(f=>{
    const aliases=[f.cs,f.csIata].map(key);
    for(const id of aliases.slice()){
      const m=id.match(/^([A-Z]{3})(\d+[A-Z]?)$/);
      if(m&&airlines[m[1]])aliases.push(airlines[m[1]]+m[2]);
    }
    return aliases.some(id=>id===q||(/^\d+$/.test(q)&&id.match(/^(?:[A-Z]{3}|[A-Z][A-Z0-9]|\d[A-Z])(\d+)$/)?.[1]===q));
  });
}
export function setupFlightSearch(form,list,airlines,focus){
  const input=form.querySelector('input'), status=form.querySelector('output'), choices=form.querySelector('div');
  let stop=()=>{};
  function reset(){stop();status.textContent='';choices.replaceChildren()}
  input.addEventListener('input',reset);
  input.addEventListener('keydown',e=>e.stopPropagation());
  function track(f){
    reset();
    if(!flightMatches(input.value,list(),airlines).includes(f)||!focus(f)){
      status.textContent='Position unavailable. Try another flight.';return;
    }
    input.blur();
    input.value=f.csIata||f.cs;
  }
  form.addEventListener('submit',e=>{
    e.preventDefault();reset();
    const available=list();
    const matches=flightMatches(input.value,available,airlines);
    if(!clean(input.value)){status.textContent='Enter a flight number.';return}
    if(!matches.length){
      const id=globalId(input.value,airlines);
      if(!id){status.textContent='Include the airline code, for example BA117.';return}
      stop=watchFlight(id,status,choices);return;
    }
    if(matches.length===1){track(matches[0]);return}
    status.textContent='Choose an aircraft';
    for(const f of matches){
      const button=document.createElement('button');
      button.type='button';button.className='btn';
      button.textContent=[f.csIata||f.cs,f.arr||f.icao24].filter(Boolean).join(' · ');
      button.onclick=()=>track(f);choices.append(button);
    }
  });
}

const codes=Object.fromEntries('BA:BAW AF:AFR LH:DLH EK:UAE QR:QTR EY:ETD TK:THY SQ:SIA CX:CPA QF:QFA NZ:ANZ JL:JAL NH:ANA KE:KAL OZ:AAR AC:ACA WS:WJA KL:KLM IB:IBE EI:EIN VS:VIR LX:SWR SK:SAS AY:FIN FR:RYR U2:EZY W6:WZZ TP:TAP AZ:ITY OS:AUA LO:LOT AI:AIC 6E:IGO ET:ETH MS:MSR SA:SAA KQ:KQA MH:MAS TG:THA GA:GIA BR:EVA CI:CAL CA:CCA MU:CES CZ:CSN LA:LAN AM:AMX CM:CMP AV:AVA Y4:VOI VB:VIV G3:GLO AD:AZU HA:HAL FX:FDX 5X:UPS 5Y:GTI SY:SCX G4:AAY B6:JBU UA:UAL AA:AAL DL:DAL WN:SWA F9:FFT AS:ASA NK:NKS'.split(' ').map(pair=>pair.split(':')));
export function globalId(value,airlines={}){
  const id=key(value);
  const match=id.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/);
  const prefix=match&&(codes[match[1]]||Object.keys(airlines).find(k=>airlines[k]===match[1]));
  if(prefix)return prefix+match[2];
  return /^(?=.*[A-Z])[A-Z0-9]{2,8}$/.test(id)?id:null;
}
export function positions(data,id,now=Date.now()){
  if(!Array.isArray(data?.ac))throw Error('No feed');
  const delay=Number.isFinite(data.now)?Math.max(0,(now-(data.now<1e11?data.now*1000:data.now))/1000):0;
  return data.ac.filter(a=>key(a.flight)===id&&Number.isFinite(a.lat)&&Math.abs(a.lat)<=90&&Number.isFinite(a.lon)&&Math.abs(a.lon)<=180&&Number.isFinite(a.seen_pos??a.seen)&&(a.seen_pos??a.seen)+delay<120);
}
const compass=d=>['N','NE','E','SE','S','SW','W','NW'][Math.round(((d%360)+360)%360/45)%8];
/* Origin and destination: free open route databases keyed by callsign. They hold the usual city pair, not today's filed plan. */
export async function flightRoute(id){
  const get=async(url)=>{
    const c=new AbortController(),t=setTimeout(()=>c.abort(),7000);
    try{const r=await fetch(url,{signal:c.signal,credentials:'omit'});return r.ok?await r.json():null}catch{return null}finally{clearTimeout(t)}
  };
  const end=a=>a&&Number.isFinite(a.latitude)&&Number.isFinite(a.longitude)?{code:a.iata_code||a.icao_code||'',city:a.municipality||a.name||'',lat:a.latitude,lon:a.longitude}:null;
  const fr=(await get('https://api.adsbdb.com/v0/callsign/'+id))?.response?.flightroute;
  const from=end(fr?.origin),to=end(fr?.destination);
  if(from&&to)return {airline:fr.airline?.name||'',from,to};
  const alt=(await get('https://hexdb.io/api/v1/route/icao/'+id))?.route?.split('-');
  if(alt?.length>=2)return {airline:'',from:{code:alt[0],city:''},to:{code:alt[alt.length-1],city:''}};
  return null;
}
function watchFlight(id,status,box){
  let active=true,timer,request,hex,route;
  const button=document.createElement('button');
  button.type='button';button.className='btn';button.textContent='Stop tracking';
  function cancel(){active=false;clearTimeout(timer);request?.abort()}
  button.onclick=()=>{cancel();status.textContent='';box.replaceChildren()};
  function show(text){status.textContent=text;box.replaceChildren(button)}
  async function refresh(){
    if(!active)return;
    if(document.hidden){timer=setTimeout(refresh,15000);return}
    request=new AbortController();
    const timeout=setTimeout(()=>request.abort(),28000);
    try{
      const data=await worldwidePosition(id,request.signal);
      if(!active)return;
      const list=positions(data,id);
      const plane=hex?list.find(a=>a.hex===hex):list[0];
      if(!plane){show(id+' · No match yet. Retrying in 20s.');flightFallback(box,id);timer=setTimeout(refresh,20000);return}
      if(!hex&&list.length>1){
        show(id+' · Choose an aircraft');
        for(const a of list){
          const pick=document.createElement('button');pick.type='button';pick.className='btn';
          pick.textContent=a.r||a.hex;pick.onclick=()=>{hex=a.hex;box.replaceChildren(button);refresh()};box.prepend(pick);
        }
        return;
      }
      hex=plane.hex;
      const {lat,lon,alt_baro:alt,gs}=plane;
      const stamp=Number.isFinite(data.now)?Math.min(Date.now(),data.now<1e11?data.now*1000:data.now):Date.now();
      const at=new Date(stamp-(plane.seen_pos??plane.seen)*1000).toISOString().slice(11,19);
      show([id,plane.r,plane.t].filter(Boolean).join(' · '));
      const details=document.createElement('small');
      const hdg=Number.isFinite(plane.track)?plane.track:plane.true_heading;
      details.textContent=[alt==='ground'?'On ground':Number.isFinite(alt)?alt.toLocaleString()+' ft':'',Number.isFinite(gs)?Math.round(gs)+' kt':'',Number.isFinite(hdg)?'Heading '+Math.round(hdg)+'° '+compass(hdg):'',at+' UTC'].filter(Boolean).join(' · ');
      const trip=document.createElement('small');trip.textContent='Looking up route…';
      route??=flightRoute(id);
      const map=document.createElement('canvas');map.width=600;map.height=300;
      map.setAttribute('aria-label','World position of '+id);
      const link=document.createElement('a');link.href='https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=8/'+lat+'/'+lon;
      link.target='_blank';link.rel='noopener noreferrer';link.textContent=lat.toFixed(3)+', '+lon.toFixed(3)+' ↗';
      const source=document.createElement('small');source.textContent=data.source+' · Updates every 20 seconds';
      box.prepend(map,trip,details,link,source);
      let ends=null;
      const drawRoute=()=>{
        if(!ends||!map.isConnected)return;
        const ctx=map.getContext('2d'),x=v=>(180+v)*600/360,y=v=>(90-v)*300/180;
        ctx.setLineDash([6,5]);ctx.strokeStyle='#ffb249';ctx.lineWidth=2;
        for(const e of ends){
          if(!e||Math.abs(e.lon-lon)>180)continue;
          ctx.beginPath();ctx.moveTo(x(e.lon),y(e.lat));ctx.lineTo(x(lon),y(lat));ctx.stroke();
          ctx.fillStyle='#fff';ctx.fillRect(x(e.lon)-3,y(e.lat)-3,6,6);
        }
        ctx.setLineDash([]);
      };
      route.then(r=>{
        if(!r){trip.textContent='Origin and destination not published for this flight.';return}
        trip.textContent=[r.airline,r.from.code+' '+r.from.city+' → '+r.to.code+' '+r.to.city,'usual route for this flight number'].filter(Boolean).join(' · ');
        ends=[r.from,r.to];drawRoute();
      });
      import('./world/borders.json').then(({default:lines})=>{
        if(!map.isConnected)return;
        const ctx=map.getContext('2d'),x=v=>(180+v)*600/360,y=v=>(90-v)*300/180;
        ctx.strokeStyle='#70999b';ctx.lineWidth=1.5;
        for(const line of lines[0]){
          ctx.beginPath();
          for(let i=0;i<line.length;i+=2){
            const move=!i||Math.abs(line[i]-line[i-2])>180;
            ctx[move?'moveTo':'lineTo'](x(line[i]),y(line[i+1]));
          }
          ctx.stroke();
        }
        drawRoute();
        ctx.beginPath();ctx.arc(x(lon),y(lat),9,0,Math.PI*2);ctx.fillStyle='#ffb249';ctx.fill();ctx.strokeStyle='white';ctx.stroke();
        if(Number.isFinite(hdg)){const h=hdg*Math.PI/180;ctx.beginPath();ctx.moveTo(x(lon),y(lat));ctx.lineTo(x(lon)+Math.sin(h)*22,y(lat)-Math.cos(h)*22);ctx.lineWidth=3;ctx.stroke()}
      }).catch(()=>map.remove());
    }catch(error){
      if(!active)return;
      show(id+' · '+error.message+'. Retrying in 20s.');flightFallback(box,id);
    }finally{clearTimeout(timeout)}
    if(active)timer=setTimeout(refresh,20000);
  }
  show('Looking up '+id+' worldwide…');refresh();return cancel;
}

async function worldwidePosition(id,signal){
  /* Use the site's proxy response before falling back to the direct AvioADSB lookup. */
  let reason='Feed unavailable';
  try{
    const data=await liveAirFeed(id,signal,false,undefined,true);
    if(positions(data,id).length)return data;
    reason=data.ac?.length?'No fresh fix':'No match';
  }catch(err){
    if(/match|empty/i.test(err.message))reason='No match';
    try{
      const data=await liveAirFeed(id,signal,false,undefined,false,true);
      if(positions(data,id).length)return data;
      reason=data.ac?.length?'No fresh fix':'No match';
    }catch(directErr){if(/match|empty/i.test(directErr.message))reason='No match'}
  }
  try{
    const data=await fetchHoustonAir(id,signal);
    if(positions(data,id).length)return data;
    reason=data.ac.length?'No fresh fix':'No match';
  }catch(err){if(/^AvioADSB 429|^Quota/.test(err.message)&&reason==='Feed unavailable')reason='Feed limit reached'}
  throw Error(reason);
}
function flightFallback(box,id){
  const code=Object.keys(codes).find(k=>codes[k]===id.slice(0,3));
  const number=code&&/^\d+[A-Z]?$/.test(id.slice(3))?code+id.slice(3):id;
  const link=document.createElement('a');
  link.href='https://www.flightradar24.com/'+(number===id?'data/flights/'+id.toLowerCase():'data/flights/'+number.toLowerCase());
  link.target='_blank';link.rel='noopener noreferrer';
  link.textContent='Backup: '+number+' on Flightradar24 ↗';
  box.prepend(link);
}
