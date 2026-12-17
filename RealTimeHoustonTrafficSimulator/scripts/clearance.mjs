// Run once after blocks.cpp. Decorate the measured rectangles with the direction
// and distance of the nearest mapped street, and reject overlap with road decks.
import fs from 'node:fs';
const dir='public/data/houston/',base=dir+'blocks/';
const read=p=>JSON.parse(fs.readFileSync(dir+p+'.json'));
const files=fs.readdirSync(base).filter(f=>f.endsWith('.bin'));
const arterial=read('roads-major').roads;
let total=0;
for(const f of files){
 const [tx,tz]=f.split('.')[0].split('_').map(Number);
 const grid=new Map(),ox=tx*4000,oz=tz*4000;
 function index(r){
  const p=r.p;
  for(let k=2;k<p.length;k+=2){
   const x=p[k-2],z=p[k-1],X=p[k],Z=p[k+1],dx=X-x,dz=Z-z;
   if(Math.max(x,X)<ox-80||Math.min(x,X)>ox+4080||Math.max(z,Z)<oz-80||Math.min(z,Z)>oz+4080)continue;
   const seg={x,z,dx,dz,L:dx*dx+dz*dz||1,w:r.w/2};
   for(let a=Math.floor((Math.min(x,X)-45)/64);a<=Math.floor((Math.max(x,X)+45)/64);a++)
    for(let b=Math.floor((Math.min(z,Z)-45)/64);b<=Math.floor((Math.max(z,Z)+45)/64);b++){
      const k=a*8192+b;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(seg);
    }
  }
 }
 arterial.forEach(index);
 for(const layer of ['local','minor'])for(let i=tx-1;i<=tx+1;i++)for(let j=tz-1;j<=tz+1;j++){
   const p='tiles/'+layer+'/'+i+'_'+j;if(fs.existsSync(dir+p+'.json'))read(p).roads.forEach(index);
 }
 const buf=fs.readFileSync(base+f);
 for(let k=0;k<buf.length;k+=16){
  const x=ox+buf.readUInt16LE(k)/10,z=oz+buf.readUInt16LE(k+2)/10,width=buf.readUInt16LE(k+4)/10,depth=buf.readUInt16LE(k+6)/10,a=buf.readUInt16LE(k+8)/20000,road=buf.readInt16LE(k+12)/10000,dist=buf.readUInt16LE(k+14)&8191;
  if(dist>4500)throw Error('Unexpected road setback');
  const r=a+Math.round((road-a)/(Math.PI/2))*Math.PI/2,sideways=Math.abs(Math.sin(r-a))>.5;
  const w=(sideways?depth:width)*.94,d=(sideways?width:depth)*.94;
  const length=dist*.01-d*.5,front=length>2&&length<22&&Math.cos(road-r)>.91;
  function blocked(u,v,margin){
   const px=x+u*Math.cos(r)+v*Math.sin(r),pz=z-u*Math.sin(r)+v*Math.cos(r);
   return grid.get(Math.floor(px/64)*8192+Math.floor(pz/64))?.some(s=>{
    const t=Math.max(0,Math.min(1,((px-s.x)*s.dx+(pz-s.z)*s.dz)/s.L));
    return Math.hypot(px-s.x-t*s.dx,pz-s.z-t*s.dz)<s.w+margin;
   });
  }
  let mask=0;
  if(w*d<490&&depth<33){
   for(const side of [-1,1]){
    if(blocked(-side*(front?w*.38:w*.54),front?d*.5+Math.min(length*.62,6):-d*.45,2.6))mask|=1;
    if(blocked(side*w*.48,-d*.46,2.1))mask|=2;
    if(blocked(side*w*.34,d*.5+.7,2.2))mask|=4;
   }
  }
  if(mask)total++;
  buf.writeUInt16LE(dist|(mask<<13),k+14);
 }
 fs.writeFileSync(base+f,buf);
}
console.log('Parcels with planting restrictions',total);
