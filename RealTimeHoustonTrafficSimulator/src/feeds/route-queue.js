// Preserve order across position refreshes. Limit both request rate and concurrency.
export function routeQueue(lookup,valid,delay=850){
 const waiting=new Set(),busy=new Set();
 let timer;
 function wake(){
  if(!timer&&waiting.size&&busy.size<2)timer=setTimeout(run,delay);
 }
 function run(){
  timer=null;
  for(const f of waiting){
   waiting.delete(f);
   if(!valid(f)||f._routeVerified)continue;
   const cs=f.cs;
   busy.add(f);f._routeState='checking';
   Promise.resolve().then(()=>lookup(f)).catch(()=>{}).finally(()=>{
    busy.delete(f);
    if(f.cs===cs)f._routeState=f._routeVerified?'found':'missing';
    else add(f,true);
    wake();
   });
   break;
  }
  wake();
 }
 function add(f,first=false){
  if(!f||!valid(f)||busy.has(f)||f._routeVerified)return;
  if(!f.cs||/^N\d/i.test(f.cs)||f.cs.toLowerCase()===f.icao24?.toLowerCase()){f._routeState='missing';return;}
  if(f._enrichAt&&Date.now()-f._enrichAt<120000)return;
  if(first){const tail=[...waiting];waiting.clear();waiting.add(f);for(const t of tail)waiting.add(t);}
  else waiting.add(f);
  wake();
 }
 return add;
}
export function matchingFlight(a,b){
 const ids=x=>[x.cs,x.csIata].filter(Boolean).map(s=>String(s).replace(/\s/g,'').toUpperCase()).filter(s=>s&&s!=='—');
 const left=ids(a),right=ids(b);
 if(left.length&&right.length)return left.some(s=>right.includes(s));
 return !!(a.reg&&b.reg&&a.reg!=='—'&&a.reg===b.reg);
}
