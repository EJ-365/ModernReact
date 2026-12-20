import inventory from './txdot-limits.json' with {type:'json'};

// TxDOT GRID maximum speed extract, 2026-12-01. Keys are Houston OSM way IDs.
// Explicit speed tags take precedence. Never turn class estimates into signs.
export function postedMph(r){
 const value=String(r.maxspeed??'').trim().match(/^(\d+(?:\.\d+)?)\s*(mph|km\/h)?$/i);
 const limit=Number(r.mph)||(value?+value[1]*(value[2]?.toLowerCase()==='mph'?1:.621371):0);
 return limit>=5&&limit<=85?Math.round(limit):inventory[r.id]||0;
}

// Remove small lateral digitizing errors only on nearly straight runs.
// Keep point count, heights, crossings and endpoints intact.
export function alignRoads(roads){
 const key=(x,z)=>Math.round(x*10)*4000000+Math.round(z*10);
 const seen=new Set(),locked=new Set();
 for(const {p} of roads){
   for(let j=0;j<p.length;j+=2){
     const id=key(p[j],p[j+1]);
     if(seen.has(id))locked.add(id);
     seen.add(id);
   }
 }
 let edits=0;
 for(const r of roads){
   const p=r.p;
   if(p.length<6||r.j||r.b||r.y||r.t||r.h.endsWith('_link'))continue;
   let src;
   for(let j=2;j<p.length-2;j+=2){
     const a=src||p,x=a[j],z=a[j+1];
     if(locked.has(key(x,z)))continue;
     const dx=x-a[j-2],dz=z-a[j-1],ex=a[j+2]-x,ez=a[j+3]-z;
     const l=dx*dx+dz*dz,m=ex*ex+ez*ez,dot=dx*ex+dz*ez;
     if(l<4||m<4||dot<=0||dot*dot<.9924*l*m)continue;
     const u=dx+ex,v=dz+ez,projection=(dx*v-dz*u)/(u*u+v*v);
     const shift2=projection*projection*(u*u+v*v);
     if(shift2<.0004||shift2>.16)continue;
     src??=p.slice();
     p[j]=x-v*projection;p[j+1]=z+u*projection;edits++;
   }
 }
 return edits;
}
