// Share the distance along simple chains so a map split doesn't restart a dash.
export function alignStripes(roads,ends,key){
 const next=new Map(),prev=new Set();
 for(const r of roads){
   if(!r.o||r.j||r.t||!r.p?.length)continue;
   const p=r.p,k=key(p.at(-2),p.at(-1)),pair=ends.get(k);
   if(pair?.length!==2)continue;
   const s=pair[0]===r?pair[1]:pair[0];
   if(!s.o||s.j||s===r||s.h!==r.h||key(s.p[0],s.p[1])!==k)continue;
   next.set(r,s);prev.add(s);
 }
 function chain(r){
   let dist=0;
   while(r&&r.stripeStart==null){
     r.stripeStart=dist;
     for(let i=2;i<r.p.length;i+=2)dist+=Math.hypot(r.p[i]-r.p[i-2],r.p[i+1]-r.p[i-1]);
     dist%=r.h==='motorway'&&/\bHOV\b/i.test((r.n||'')+' '+(r.r||''))?122:12.2;
     r=next.get(r);
   }
 }
 for(const r of next.keys())if(!prev.has(r))chain(r);
 for(const r of next.keys())chain(r);
}

export function boulevardRow(r,place){
 if(!/\b(boulevard|blvd)\b/i.test(r.n||'')||r.b||r.t||r.j||r.y>0||!(r.w>0)||
    !/^(primary|secondary|tertiary|residential|unclassified)$/.test(r.h))return;
 // Chainage across bends. Leave both ends open for visibility.
 const p=r.p;
 let length=0;
 for(let i=2;i<p.length;i+=2)length+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]);
 if(length<36)return;
 const count=1+Math.floor((length-36)/19),start=(length-(count-1)*19)/2;
 let along=0,d=start;
 for(let i=2;i<p.length;i+=2){
   const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,L=Math.hypot(dx,dz);
   if(!L)continue;
   for(;d<=along+L&&d<=length-17;d+=19){
     const u=(d-along)/L;
     const side=(r.w*.5+6.5)/L;
     if(place(x+dx*u-dz*side,z+dz*u+dx*side,dx/L,dz/L)===false)return;
     if(!r.o||r.o==='no'||r.o==='0')if(place(x+dx*u+dz*side,z+dz*u-dx*side,dx/L,dz/L)===false)return;
   }
   along+=L;
 }
}
