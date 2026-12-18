const aliases={street:'st',drive:'dr',court:'ct',lane:'ln',road:'rd',avenue:'ave',boulevard:'blvd',freeway:'fwy',parkway:'pkwy',highway:'hwy',south:'s',north:'n',west:'w',east:'e',terrace:'ter',trail:'trl',place:'pl',circle:'cir',way:'way',crescent:'cres',texas:'tx'};
export const words=s=>String(s).toLowerCase().replace(/[.']/g,'').match(/[a-z0-9]+/g)?.map(x=>Object.hasOwn(aliases,x)?aliases[x]:x)||[];
const suffixes=new Set('st dr ct ln rd ave blvd fwy pkwy hwy ter trl pl cir way cres'.split(' '));
export function streetQuery(q,r){
 const street=r.st||r.n;
 const parts=words(q), desired=words(street);
 if(!q.includes(',') && parts.length>desired.length+1 && desired.every((w,i)=>parts[i+1]===w))return q;
 const area=q.includes(',')?q.slice(q.indexOf(',')):r.city?', '+r.city+', TX '+(r.pc||''):', TX';
 return parts[0]+' '+street+area;
}
export function matchesAddress(q,r,partial=false){
 const name=words(r.n),target=words(q);
 if(!/^\d+[a-z]?$/.test(target[0]))return true;
 if(name[0]!==target[0]||target.length<2)return false;
 const ignore=new Set(['tx','us','usa']);
 const wanted=target.slice(1).filter(t=>!ignore.has(t));
 const got=name.slice(1).filter(t=>!ignore.has(t));
 if(!wanted.length||!got.length)return false;
 // Never skip arbitrary words in the street or silently change the direction.
 for(let i=0,j=0;i<wanted.length;i++,j++){
   const t=wanted[i];
   if(!got[j])return false;
   if(got[j]===t||partial&&i===wanted.length-1&&got[j].startsWith(t))continue;
   if(suffixes.has(got[j])&&!suffixes.has(t)&&i>0)j++;
   if(/^\d{5}$/.test(t)&&got.slice(j).includes(t))continue;
   if(got[j]!==t)return false;
 }
 return partial||wanted.length>=2 && (wanted.length>=got.length||suffixes.has(wanted.at(-1))||
   words(r.n.split(',')[0]).slice(1).every((t,i)=>wanted[i]===t));
}
