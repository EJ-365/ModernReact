import catalog from '../world/catalog.json' with {type:'json'};
const cities=new Map(catalog.cities.filter(c=>c.apt?.code).map(c=>[c.apt.code,{c:c.name,n:c.apt.name}]));
// Names go into card markup. Only consume plain text with a matching airport code.
const label=s=>typeof s==='string'?s.replace(/[<>&"\x00-\x1f]/g,'').trim().slice(0,90):'';
export function recordAirport(code,airport){
 if(!/^[A-Z0-9]{3,4}$/.test(code)||!airport)return;
 const c=label(airport.municipality)||label(airport.city);
 if(!c)return;
 if(!cities.has(code)&&cities.size>=800)return;
 cities.set(code,{c,n:label(airport.name)});
}
export const airportLabel=code=>cities.get(code);
