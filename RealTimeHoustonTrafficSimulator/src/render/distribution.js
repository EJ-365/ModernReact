// Illustrative overhead distribution, anchored to streamed street frames.
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export function poleModel(wires=false){
 const parts=[];
 function add(g,x,y,z,color){
  const a=new Float32Array(g.attributes.position.count*3),c=new T.Color(color);
  for(let i=0;i<a.length;i+=3)c.toArray(a,i);
  g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g.translate(x,y,z));
 }
 if(wires){
  for(const x of [-1.4,0,1.4])for(let i=0;i<6;i++){
   const y=t=>11.45-3.6*t*(1-t),a=y(i/6),b=y((i+1)/6);
   add(new T.BoxGeometry(.035,.035,1/6).applyMatrix4(new T.Matrix4().makeShear(0,0,0,0,0,(b-a)*6)),x,(a+b)/2,(i+.5)/6,0x33393a);
  }
 }else{
  add(new T.CylinderGeometry(.125,.225,12,8),0,6,0,0x77553d);
  add(new T.BoxGeometry(3.3,.19,.18),0,11,0,0x866246);
  for(const x of [-1.4,0,1.4])add(new T.CylinderGeometry(.115,.085,.36,6),x,11.27,0,0x435b59);
  for(const d of [-1,1])add(new T.BoxGeometry(.065,1.4,.07).rotateZ(-d*.83),d*.52,10.47,0,0x4d5251);
  add(new T.BoxGeometry(.55,.11,.16),0,8.43,.16,0x444749);
  add(new T.CylinderGeometry(.33,.33,.84,10),0,8.9,.48,0xb1b8b6);
  add(new T.CylinderGeometry(.37,.37,.08,10),0,9.34,.48,0x67757b);
 }
 return mergeGeometries(parts);
}
export function distribution(scene,hr,onPave){
 const material=new T.MeshLambertMaterial({vertexColors:true});
 const [posts,lines]=[false,true].map(w=>{
  const m=new T.InstancedMesh(poleModel(w),material,768);m.count=0;m.frustumCulled=false;
  m.name=w?'Distribution spans':'Utility poles';scene.add(m);return m;
 });
 const bins=new Map(),byTile=new Map(),cell=(x,z)=>Math.floor(x/800)+','+Math.floor(z/800);
 let dirty=true,lx=Infinity,lz=Infinity;
 function ingest(tag,ways){
  const list=[];
  for(const {r,f,ys,cy} of ways){
   if(!r||!f||r.b||r.t||r.y>0||!['primary','secondary','tertiary','unclassified','residential'].includes(r.h))continue;
   const seed=Math.imul(Number(r.id)||1,2654435761)>>>0;
   if(seed%100>=(r.h==='residential'?22:80))continue;
   const end=f.cum[f.n-1],side=seed%3?1:-1,off=side*((r.w||7)*.5+2.65);
   if(end<68)continue;
   let i=1,prev=null;
   for(let d=13;d<=end-11;d+=43){
    while(i<f.n-1&&f.cum[i]<d)i++;
    const t=(d-f.cum[i-1])/Math.max(.001,f.cum[i]-f.cum[i-1]),a=2*i,p=f.pts;
    const x=p[a-2]+t*(p[a]-p[a-2])+off*f.nx[i],z=p[a-1]+t*(p[a+1]-p[a-1])+off*f.nz[i];
    const y=(cy||0)+(ys?ys[i-1]+t*(ys[i]-ys[i-1]):0);
    if(!Number.isFinite(x+z+y)||y>1||y< -1||x*x+z*z<1150**2||onPave(x,z,y)){prev=null;continue}
    const row={x,y,z,yaw:Math.atan2(-f.nz[i],f.nx[i])};
    if(prev){
     const dx=x-prev.x,dz=z-prev.z,len=Math.hypot(dx,dz);
     if(len>40&&len<46&&Math.abs(prev.y-y)<.25){prev.len=len;prev.yaw=row.yaw=Math.atan2(dx,dz)}
    }
    prev=row;const key=cell(x,z);
    if(!bins.has(key))bins.set(key,new Set());
    bins.get(key).add(row);list.push(row);
   }
  }
  byTile.set(tag,list);if(list.length)dirty=true;
 }
 function drop(tag){
  for(const p of byTile.get(tag)||[]){const k=cell(p.x,p.z),b=bins.get(k);b.delete(p);if(!b.size)bins.delete(k)}
  byTile.delete(tag);dirty=true;
 }
 // Yield between portions of the major road index to keep startup responsive.
 let start=0;
 function major(){
  const stop=Math.min(hr.net.length,start+450);
  ingest('base:'+start,hr.net.slice(start,stop));start=stop;
  if(start<hr.net.length)setTimeout(major,16);
 }
 major();
 hr.onTile((event,id,ways)=>{drop(id);if(event==='add')ingest(id,ways)});
 const mat=new T.Matrix4(),scale=new T.Vector3();
 return ({x,y,z})=>{
  if(y>1700){posts.visible=lines.visible=false;return}
  posts.visible=lines.visible=true;
  if(!dirty&&(x-lx)**2+(z-lz)**2<45**2)return;
  lx=x;lz=z;dirty=false;posts.count=lines.count=0;
  const seen=new Set();
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const b=bins.get(cell(x+i*800,z+j*800));if(!b)continue;
   for(const p of b){
    if(posts.count>=768||(x-p.x)**2+(z-p.z)**2>780**2)continue;
    const key=Math.round(p.x/3)+','+Math.round(p.z/3);
    if(seen.has(key))continue;seen.add(key);
    mat.makeRotationY(p.yaw).setPosition(p.x,p.y,p.z);
    posts.setMatrixAt(posts.count++,mat);
    if(p.len)lines.setMatrixAt(lines.count++,mat.scale(scale.set(1,1,p.len)));
   }
  }
  posts.instanceMatrix.needsUpdate=lines.instanceMatrix.needsUpdate=true;
 };
}
