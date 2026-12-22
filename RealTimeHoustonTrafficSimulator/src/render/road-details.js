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

// Match facing one-way carriageways locally. Require a real gap between
// pavement edges and leave the ends of each segment open for turning lanes.
export function medianRows(roads,place){
 const groups=new Map();
 for(const r of roads){
   if(!r.o||r.o==='no'||r.o==='0'||r.b||r.t||r.tunnel||r.y||r.j||!r.w||!/^(trunk|primary|secondary|tertiary)$/.test(r.h))continue;
   const key=['TX 6','US 90 Alt'].includes(r.r)?r.r:/^(Post Oak Boulevard|Montrose Boulevard|Kirby Drive|Memorial Drive|Allen Parkway)$/i.test(r.n)?r.n:null;
   if(!key)continue;
   if(!groups.has(key))groups.set(key,[]);
   const p=r.p;
   for(let i=2;i<p.length;i+=2){
     const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,L=Math.hypot(dx,dz);
     if(L<9)continue;
     groups.get(key).push({x,z,L,u:dx/L,v:dz/L,w:r.w});
   }
 }
 for(const [key,segments] of groups)for(const a of segments){
   if(a.u<0||a.u===0&&a.v<0)continue;
   for(let d=13;d<a.L-13;d+=21){
     const x=a.x+a.u*d,z=a.z+a.v*d;
     let best=42,gap=0;
     for(const b of segments){
       if(a.u*b.u+a.v*b.v>-.982)continue;
       const dx=b.x-x,dz=b.z-z,t=-dx*b.u-dz*b.v;
       if(t<7||t>b.L-7)continue;
       const across=(dx+t*b.u)*a.v-(dz+t*b.v)*a.u;
       if(across<=0||across>=best)continue;
       best=across;gap=across-(a.w+b.w)/2;
     }
     if(gap<9||gap>23)continue;
     const m=(gap+a.w)/2;
     place(x+a.v*m,z-a.u*m,a.u,a.v,gap,key);
   }
 }
}
