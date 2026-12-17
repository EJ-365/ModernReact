const aliases={street:'st',drive:'dr',court:'ct',lane:'ln',road:'rd',avenue:'ave',boulevard:'blvd',freeway:'fwy',parkway:'pkwy',highway:'hwy',south:'s',north:'n',west:'w',east:'e',terrace:'ter',trail:'trl',place:'pl',circle:'cir',way:'way',crescent:'cres',texas:'tx'};
export const words=s=>String(s).toLowerCase().replace(/[.']/g,'').match(/[a-z0-9]+/g)?.map(x=>aliases[x]||x)||[];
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
 let j=1;
 for(let i=1;i<target.length;i++){
  if(['tx','us','usa'].includes(target[i]))continue;
  if(i===1&&name[j]!==target[i]&&['n','s','e','w'].includes(name[j]))j++;
  while(j<name.length&&name[j]!==target[i]&&!(partial&&i===target.length-1&&name[j].startsWith(target[i]))){
   if(i===1||suffixes.has(target[i]))return false;
   j++;
  }
  if(j++>=name.length)return false;
 }
 return true;
}
