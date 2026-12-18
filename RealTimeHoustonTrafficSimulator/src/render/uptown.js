import {liveOak} from './live-oak.js';
import * as T from 'three';
// Houston road pack, metres. Coordinates follow the local OSM way data.
// All street furniture and landmarks share one static, vertex-coloured batch.
const avenues=new Set(['Heights Boulevard','Tanglewood Boulevard','River Oaks Boulevard','Montrose Boulevard','West Gray Street','Harrisburg Boulevard','Main Street','Texas Avenue','Preston Street','McKinney Street','Gray Street']);
export function uptown(roads,landmarks=true,eco=false){
 const p=[],n=[],colors=[],index=[],box=new T.BoxGeometry();
 const matrix=new T.Matrix4(),normal=new T.Matrix3(),v=new T.Vector3(),color=new T.Color();
 function part(g,x,y,z,w,h,d,c,angle=0,tilt=0){
   matrix.makeRotationFromEuler(new T.Euler(tilt,angle,0,'YXZ')).scale(v.set(w,h,d)).setPosition(x,y,z);
   normal.getNormalMatrix(matrix);color.set(c);
   const off=p.length/3,a=g.attributes;
   for(let i=0;i<a.position.count;i++){
     v.fromBufferAttribute(a.position,i).applyMatrix4(matrix);p.push(v.x,v.y,v.z);
     v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal);n.push(v.x,v.y,v.z);
     colors.push(color.r,color.g,color.b);
   }
   if(g.index)for(const i of g.index.array)index.push(off+i);
   else for(let i=0;i<a.position.count;i++)index.push(off+i);
 }
 const instances=[];
 function tree(x,z,compact=false){instances.push([x,z,compact]);}
 for(const r of roads){
   const post=landmarks&&r.n==='Post Oak Boulevard';
   if((landmarks?!post:!avenues.has(r.n))||!r.o||r.b||r.t||!(r.w>0))continue;
   const a=r.p;
   for(let i=2;i<a.length;i+=2){
     const x=a[i-2],z=a[i-1],dx=a[i]-x,dz=a[i+1]-z,L=Math.hypot(dx,dz);
     if(!post){
       if(L<36||Math.abs(x)>11600||Math.abs(z)>5550)continue;
       const compact=Math.abs(x)<1950||!r.n.endsWith('Boulevard');
       const side=r.w/2+(compact?2.15:3.65),spacing=eco?32:compact?23:17;
       for(let j=15;j<L-14;j+=spacing){
         const tx=x+(dx*j-dz*side)/L,tz=z+(dz*j+dx*side)/L;
         if(typeof window!=='undefined'&&(window.HTS_LIGHTS2?.onPave?.(tx,tz,.45)||window.HTS_OSM_CITY?.occupied?.(tx,tz,.35)))continue;
         instances.push([tx,tz,compact]);
       }
       continue;
     }
     if(L<18||z<850||z>2820||Math.abs(dz)<L*.62)continue;
     const u=dx/L,v=dz/L,theta=Math.atan2(u,v),side=r.w/2+2.8;
     const x0=x-v*side,z0=z+u*side;
     part(box,x0+dx/2,.23,z0+dz/2,4.3,.16,L-12,0xd5c8af,theta);
     part(box,x0+dx/2+v*.65,.325,z0+dz/2-u*.65,.34,.04,L-12,0x967860,theta);
     for(let j=11;j<L-9;j+=14)tree(x0+u*j-v*1.15,z0+v*j+u*1.15);
   }
 }
 if(landmarks){
 // Two glazed vaults aligned with the long wings of the mapped mall.
 function arcade(x,z,len,angle){
   const u=Math.sin(angle),v=Math.cos(angle);
   for(const side of [-1,1]){
     part(box,x+side*4.5*v,11,z-side*4.5*u,9,.48,len,0x81a6b6,angle,0);
   }
   part(box,x,11.75,z,8,1.15,len,0xadcbd3,angle);
   for(let i=-len/2;i<=len/2;i+=6)part(box,x+u*i,12.45,z+v*i,18.5,.32,.46,0xe6e4d9,angle);
   for(const side of [-1,1])part(box,x+side*9*v,10.7,z-side*9*u,.75,3.4,len,0xd8d4c8,angle);
 }
 arcade(-9041,2545,400,.035);arcade(-8929,2405,188,Math.PI/2);
 // Curving water face just inside the existing mapped concrete shell.
 const X=-8759.9,Z=2784.8;
 for(let i=0;i<32;i++){
   const a=(i+.5)*Math.PI/32;
   part(box,X+10.9*Math.cos(a),9.7,Z+10.9*Math.sin(a),1.12,18.6,.32,i%3?0xa4c5cd:0xc3dadd,Math.PI/2-a);
 }
 part(box,X,.35,Z+2,23,.26,13,0x6795a5);
 for(const side of [-1,1]){
   part(box,X+side*20,.23,2738,3,.16,104,0xd9cbae);
   for(let i=0;i<8;i++)tree(X+side*16,2693+11*i);
 }
 part(box,X,.25,2773,43,.18,4,0xd8c6ae);
 }
 box.dispose();
 if(!landmarks)return streetOaks(instances);
 const geo=new T.BufferGeometry();
 for(const [key,a] of [['position',p],['normal',n],['color',colors]])geo.setAttribute(key,new T.Float32BufferAttribute(a,3));
 geo.setIndex(index);geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
 mesh.name='Post Oak and Galleria';mesh.userData.trees=instances.length;
 mesh.userData.oakLocations=instances;
 return mesh;
}
export function streetOaks(instances){
 if(!instances.length)return null;
 const oak=liveOak(),rows=new T.InstancedMesh(oak.geo,oak.mat,instances.length);
 const stems=new T.InstancedMesh(new T.CylinderGeometry(.105,.19,1,6).translate(0,.5,0),new T.MeshLambertMaterial({color:0x5d4936}),instances.length);
 const m=new T.Matrix4(),v=new T.Vector3(),c=new T.Color();
 for(const [i,[x,z,compact]] of instances.entries()){
   const h=(compact?8.1:11.8)*(1+.14*Math.sin(x*3+z));
   m.makeRotationY(x+z).scale(v.set(h*.34,h*.425,h*.35)).setPosition(x,0,z);
   rows.setMatrixAt(i,m);
   rows.setColorAt(i,c.setHex([0x567436,0x435f36,0x648447,0x3c6536][i%4]));
   stems.setMatrixAt(i,m.makeScale(h*.18,h*.51,h*.18).setPosition(x,0,z));
 }
 rows.name='Houston street trees';rows.userData.sharedOak=true;
 rows.computeBoundingSphere();stems.computeBoundingSphere();rows.add(stems);
 stems.geometry.addEventListener('dispose',()=>stems.material.dispose());
 return rows;
}
