// Only ordinary two-way residential streets with space beyond the travel lane.
export function curbStreet(r){
 return r.h==='residential'&&r.w>=7&&r.w<=9&&+r.l===2&&!r.o&&!r.b&&!r.t&&!r.j&&!r.y&&
 !['no','none','no_parking','no_stopping'].includes(r.parking);
}
const key=(x,z)=>Math.floor(x/32)*16384+Math.floor(z/32);
const add=(grid,k,v)=>{let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(v)};
const indices=new WeakMap();
export function streetIndex(tile){
 if(!tile?.roads)return null;
 if(indices.has(tile))return indices.get(tile);
 const grid=new Map();
 for(const road of tile.roads){
  const p=road.p;
  for(let i=2;i<p.length;i+=2){
   const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,L=Math.hypot(dx,dz);
   if(L<.1)continue;
   const seg={road,x,z,ux:dx/L,uz:dz/L,L,hw:road.w/2};
   for(let a=Math.floor((Math.min(x,p[i])-18)/32);a<=Math.floor((Math.max(x,p[i])+18)/32);a++)
    for(let b=Math.floor((Math.min(z,p[i+1])-18)/32);b<=Math.floor((Math.max(z,p[i+1])+18)/32);b++)add(grid,a*16384+b,seg);
  }
 }
 indices.set(tile,grid);return grid;
}
export function planCurb(index,fronts,blocked=()=>false,trunks=[]){
 if(!index)return [];
 const occupied=new Map(),cars=[];
 function mark(x,z,r){
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)add(occupied,key(x+i*32,z+j*32),{x,z,r});
 }
 for(const o of trunks)mark(o.x,o.z,3.2);
 for(const f of fronts)mark(f.x+f.driveX*Math.cos(f.r),f.z-f.driveX*Math.sin(f.r),5.65);
 for(const f of fronts){
  if(!f.candidate)continue;
  const dx=Math.cos(f.r),dz=-Math.sin(f.r),u=-Math.sign(f.driveX)*3.15;
  const a=f.x+u*dx,b=f.z+u*dz;
  const segments=index.get(key(a,b))||[];
  for(const s of segments){
   if(!curbStreet(s.road)||Math.abs(dx*s.ux+dz*s.uz)<.997)continue;
   const d=(a-s.x)*s.ux+(b-s.z)*s.uz;
   if(d<14||d>s.L-14)continue;
   const lateral=(a-s.x)*-s.uz+(b-s.z)*s.ux;
   if(Math.abs(Math.abs(lateral)-s.hw)>.65)continue;
   const side=Math.sign(lateral),tx=side*s.ux,tz=side*s.uz;
   const x=s.x+d*s.ux-tz*(s.hw+.53),z=s.z+d*s.uz+tx*(s.hw+.53);
   if((occupied.get(key(x,z))||[]).some(o=>(x-o.x)**2+(z-o.z)**2<o.r*o.r))continue;
   if(segments.some(q=>{
    if(q===s)return false;
    const v=Math.min(q.L,Math.max(0,(x-q.x)*q.ux+(z-q.z)*q.uz));
    return (x-q.x-v*q.ux)**2+(z-q.z-v*q.uz)**2<(q.hw+7)**2;
   }))continue;
   if([-2.6,0,2.6].some(t=>blocked(x+t*tx,z+t*tz,tx,tz)))continue;
   mark(x,z,7.4);
   f.setBackWalk?.();
   cars.push({x,z,r:Math.atan2(tx,tz),tone:f.tone});
   break;
  }
 }
 return cars;
}
// The curb recess, bodywork, windows, wheels and contact shadow reuse the house batches.
export function drawCurb(car,solid,wheels,pads){
 const {x,z,r,tone}=car,si=Math.sin(r),co=Math.cos(r);
 const put=(arr,u,v,y,sx,sy,sz,c)=>arr.push({x:x+u*co+v*si,z:z-u*si+v*co,y,sx,sy,sz,r,c});
 const paint=[0x722e27,0xc4c5c1,0x293a50,0x313336,0xf3efe2,0x60696f,0x495247][tone%7];
 const suv=tone%3===0;
 put(solid,0,0,.14,2.35,.224,6.25,0x626262);
 put(solid,-1.13,0,.364,.15,.10,6.25,0xb9b7ac);
 put(pads,0,0,.372,2.45,1,5.55,0xffffff);
 put(solid,0,0,.645,1.82,.64,4.44,paint);
 put(solid,0,-.18,1.285,1.62,suv ? .69 : .53,suv?3.04:2.61,0x25333f);
 put(solid,0,-.18,suv?1.97:1.81,1.65,.095,suv?3.08:2.65,paint);
 put(solid,0,-.34,1.28,1.65,.56,.11,paint);
 for(const end of [-1,1]){
  put(solid,0,end*2.22,.61,1.76,.13,.06,0x2f3334);
  put(solid,0,end*2.26,.77,.42,.17,.03,0xc2c2bc);
  for(const side of [-1,1]){
   put(wheels,side*.84,end*1.43,.703,1,1,1,0x1b1c1f);
   put(solid,side*.61,end*2.22,.94,.44,.16,.055,end===1?0xede6d4:0x932c24);
  }
 }
}
