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
   if(p.length<6||r.j||r.t||r.tunnel)continue;
   const ramp=r.b||r.y||r.h.endsWith('_link');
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
     if(ramp){
       // Correct only isolated alternating surveying noise on straight spans.
       // Protect flyover arcs, gore points, shared nodes and height samples.
       if(j<4||j+4>=p.length||shift2>.0225||dot*dot<.999*l*m)continue;
       const prev=(x-a[j-4])*dz-(z-a[j-3])*dx;
       const next=ex*(a[j+5]-z)-ez*(a[j+4]-x);
       const turn=dx*ez-dz*ex;
       if(prev*turn>=0||next*turn>=0)continue;
     }
     src??=p.slice();
     p[j]=x-v*projection;p[j+1]=z+u*projection;edits++;
   }
 }
 return edits;
}

// A shared cross-section keeps asphalt, shoulder paint and guardrails together
// where two parts of a curved freeway have different endpoint tangents.
export function joinDecks(ends){
 let count=0;
 for(let pair of ends.values()){
   // Preserve the through deck at a ramp split. Never pair ambiguous forks.
   if(pair.length>2 && pair.length<=5){
     const main=pair.filter(r=>r.h==='motorway'||r.h==='trunk');
     if(main.length!==2||pair.some(r=>!main.includes(r)&&!r.h?.endsWith('_link')))continue;
     pair=main;
   }
   if(pair.length!==2)continue;
   let [a,b]=pair;
   if(a===b||!a.o||!b.o||a.h!==b.h||!/^(motorway|trunk)(_link)?$/.test(a.h)||a.j||b.j)continue;
   if(a.p.at(-2)!==b.p[0]||a.p.at(-1)!==b.p[1])[a,b]=[b,a];
   if(a.p.at(-2)!==b.p[0]||a.p.at(-1)!==b.p[1])continue;
   const dx=b.p[0]-a.p.at(-4),dz=b.p[1]-a.p.at(-3),ex=b.p[2]-b.p[0],ez=b.p[3]-b.p[1];
   const l=Math.hypot(dx,dz),m=Math.hypot(ex,ez);
   if(l<1||m<1)continue;
   const dot=(dx*ex+dz*ez)/(l*m);
   if(dot<.78)continue;
   if(a.w>0&&b.w>0&&Math.abs(a.w-b.w)<16){
     a.endDeckWidth=b.startDeckWidth=(a.w+b.w)/2;
   }
   if(dot>.99999999)continue;
   const x=dx/l+ex/m,z=dz/l+ez/m,n=Math.hypot(x,z);
   a.endJoin=b.startJoin=[-z/n,x/n,2/n];count++;
 }
 return count;
}
