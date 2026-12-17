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
 const buf=fs.readFileSync(base+f),out=Buffer.alloc(buf.length/12*16);let t=0;
 for(let k=0;k<buf.length;k+=12){
  const x=ox+buf.readUInt16LE(k)/10,z=oz+buf.readUInt16LE(k+2)/10,w=buf.readUInt16LE(k+4)/10,d=buf.readUInt16LE(k+6)/10,a=buf.readUInt16LE(k+8)/20000;
  let dist=45,angle=0;
  for(const s of grid.get(Math.floor(x/64)*8192+Math.floor(z/64))||[]){
    const u=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.z)*s.dz)/s.L));
    const dx=s.x+u*s.dx-x,dz=s.z+u*s.dz-z,r=Math.hypot(dx,dz)-s.w;
    if(r<dist){dist=r;angle=Math.atan2(dx,dz)}
  }
  const depth=Math.abs(Math.sin(angle-a))*w/2+Math.abs(Math.cos(angle-a))*d/2;
  if(dist<Math.min(36,depth*.76))continue;
  buf.copy(out,t,k,k+12);out.writeInt16LE(Math.round(angle*10000),t+12);out.writeUInt16LE(Math.round(dist*100),t+14);t+=16;
 }
 fs.writeFileSync(base+f,out.subarray(0,t));total+=t/16;
}
fs.writeFileSync(base+'index.json',JSON.stringify({total,files,source:'Microsoft Global ML Building Footprints, CDLA Permissive 2.0. Street distances from OpenStreetMap contributors, ODbL.'}));
console.log(total);
