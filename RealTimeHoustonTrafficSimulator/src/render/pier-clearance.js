// Index proposed supports only. Check each against lower road segments once
// while building the tile, then discard the temporary grid.
export function clearPiers(piers,roads){
 const cells=new Map(),key=(x,z)=>x*100000+z,cell=v=>Math.floor(v/40);
 const pending=piers.map(([x,z,top,ang,w])=>{
   const n=w>22?3:w>12.5?2:1,points=[];
   for(let i=0;i<n;i++){
     const offset=n===1?0:(i/(n-1)-.5)*w*.62;
     const p={x:x+Math.cos(ang)*offset,z:z-Math.sin(ang)*offset,top,offset};
     const k=key(cell(p.x),cell(p.z));
     if(!cells.has(k))cells.set(k,[]);
     cells.get(k).push(p);points.push(p);
   }
   return points;
 });
 for(const {f,r,ys,cy} of roads){
   const pad=Math.max(r.w||7,r.wa||0,r.wb||0)/2+1.6;
   for(let i=1;i<f.n;i++){
     const x=f.pts[2*i-2],z=f.pts[2*i-1],b=f.pts[2*i],d=f.pts[2*i+1],dx=b-x,dz=d-z;
     for(let u=cell(Math.min(x,b)-pad);u<=cell(Math.max(x,b)+pad);u++)
     for(let v=cell(Math.min(z,d)-pad);v<=cell(Math.max(z,d)+pad);v++){
       const points=cells.get(key(u,v));if(!points)continue;
       for(const p of points){
         if(p.blocked)continue;
         const t=Math.min(1,Math.max(0,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)));
         const y=(cy||0)+(ys?(1-t)*ys[i-1]+t*ys[i]:0);
         if(y<p.top && (x+t*dx-p.x)**2+(z+t*dz-p.z)**2<pad*pad)p.blocked=true;
       }
     }
   }
 }
 return pending.map(row=>row.filter(p=>!p.blocked).map(p=>p.offset));
}
