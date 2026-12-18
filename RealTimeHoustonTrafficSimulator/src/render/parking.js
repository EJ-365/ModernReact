import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
function hash(x,z){
 let n=Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663);
 n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;
}
// Same 16.8 x 17.4 m repeating grid as the stripe texture. Leave the central aisle open.
export function surfaceBays(poly,angle,inside,eco=false){
 const f=poly[0],c=Math.cos(angle),s=Math.sin(angle),out=[];
 let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
 for(let i=0;i<f.length;i+=2){
   const dx=f[i]-f[0],dz=f[i+1]-f[1],u=c*dx+s*dz,v=c*dz-s*dx;
   l=Math.min(l,u);r=Math.max(r,u);b=Math.min(b,v);t=Math.max(t,v);
 }
 const trials=Math.ceil((r-l)/2.8)*Math.ceil((t-b)/17.4);
 if(!Number.isFinite(trials)||trials>30000)return out;
 const density=(eco?.27:.47)*Math.min(1,380/Math.max(1,trials));
 const holes=poly.slice(1);const fits=(x,z)=>inside(f,x,z)&&!holes.some(h=>inside(h,x,z));
 for(let j=Math.floor(b/17.4);j<=Math.ceil(t/17.4);j++)for(let i=Math.floor(l/2.8);i<=Math.floor(r/2.8);i++){
   for(let side=-1;side<=1;side+=2){
     const u=(i+.5)*2.8,v=j*17.4+side*2.74;
     const x=f[0]+c*u-s*v,z=f[1]+s*u+c*v;
     if(hash(x,z)>density||!fits(x,z))continue;
     let safe=true;
     for(let a=-1;a<=1;a+=2)for(let d=-1;d<=1;d+=2)
       if(!fits(x+a*c*1.08-d*s*2.46,z+a*s*1.08+d*c*2.46))safe=false;
     if(safe)out.push({x,z,y:.15,r:-angle+(side>0?Math.PI:0)});
   }
 }
 return out;
}
// Only create inset curb spaces alongside long straight downtown blocks.
const streets=new Set(['Prairie Street','Congress Street','Walker Street','Austin Street','Caroline Street','Polk Street','Bell Street','Jackson Street']);
export function curbBays(roads){
 const bays=[];
 for(const road of roads){
   if(!streets.has(road.n)||!road.o||road.b||road.t||!(road.w>0))continue;
   const p=road.p;
   for(let i=2;i<p.length;i+=2){
     const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,L=Math.hypot(dx,dz);
     if(L<48||Math.hypot(x,z)>1750)continue;
     for(let j=19;j<L-18;j+=7.2){
       const a=x+(j*dx-(road.w/2+1.37)*dz)/L,b=z+(j*dz+(road.w/2+1.37)*dx)/L;
       if(hash(a,b)<.55)bays.push({x:a,z:b,y:.38,r:Math.atan2(dx,dz),curb:true});
     }
   }
 }
 return bays;
}
function parts(rows){
 const pieces=rows.map(([x,y,z,w,h,d,col])=>{
   const geo=new T.BoxGeometry(w,h,d).translate(x,y,z);
   const rgb=new T.Color(col),colors=[];
   for(let i=0;i<24;i++)colors.push(rgb.r,rgb.g,rgb.b);
   geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));return geo;
 });
 const merged=mergeGeometries(pieces);for(const g of pieces)g.dispose();return merged;
}
let kit;
export function parkedCars(list){
 if(!list.length)return null;
 if(!kit){
   const trim=[[0,.97,0,1.68,.69,2.54,0x293b48],[0,.29,0,1.6,.22,4.1,0x23272b]];
   for(const sign of [-1,1]){
     for(const axle of [-1,1])trim.push([sign*.85,.32,axle*1.43,.23,.61,.62,0x232326]);
     trim.push([sign*.59,.61,2.21,.46,.16,.045,0xf7e8c9],[sign*.58,.67,-2.21,.48,.16,.045,0x9c3431]);
   }
   kit=[parts([[0,.59,0,1.82,.59,4.4,0xffffff],[0,1.35,0,1.61,.13,2.35,0xffffff],[0,1.05,0,1.71,.56,.13,0xffffff]]),parts(trim),parts([[0,-.11,0,2.83,.19,6.92,0x595959],[0,-.008,3.36,2.57,.02,.09,0xe9decc]])];
 }
 const root=new T.Group(),m=new T.Matrix4(),v=new T.Vector3(),col=new T.Color();
 const palette=[0xf1eee8,0x535c63,0xacb2b6,0x22344a,0x36383e,0x8f302b,0xe2dfdc,0x888780];
 for(let layer=0;layer<(list[0].curb?3:2);layer++){
   const mesh=new T.InstancedMesh(kit[layer],new T.MeshLambertMaterial({vertexColors:true}),list.length);
   mesh.userData.parked=true;
   list.forEach(({x,y,z,r},i)=>{
     const q=hash(z,x),scale=layer===2?1:.94+q*.11;
     m.makeRotationY(r).scale(v.set(scale,layer===2?1:q>.62?1.16:1,scale)).setPosition(x,y,z);
     mesh.setMatrixAt(i,m);
     if(!layer)mesh.setColorAt(i,col.setHex(palette[Math.floor(q*palette.length)]));
   });
   mesh.computeBoundingSphere();root.add(mesh);
 }
 root.name='Stationary parking';return root;
}

// Test the centre plus nose and tail against crossing streets and access roads.
export function clearBay({x,z,r,y},paved){
 if(!paved)return true;
 const dx=Math.sin(r)*2.3,dz=Math.cos(r)*2.3;
 return !paved(x,z,y)&&!paved(x+dx,z+dz,y)&&!paved(x-dx,z-dz,y);
}
