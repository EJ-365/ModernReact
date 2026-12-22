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
  function reset(){status.textContent='';choices.replaceChildren()}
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
    if(!available.length){status.textContent='Waiting for live aircraft. Try again shortly.';return}
    if(!matches.length){status.textContent='No match in local airspace. Try the operating airline’s callsign.';return}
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
