import * as T from 'three';
export function roll(v,x,z,yaw,r){
  if(v.rollX!=null){
    const d=(x-v.rollX)*Math.sin(yaw)+(z-v.rollZ)*Math.cos(yaw);
    if(Math.abs(d)<25)v.phaseWheel=((v.phaseWheel||0)+d/r)%(2*Math.PI);
  }
  v.rollX=x;v.rollZ=z;return v.phaseWheel||0;
}
export function rollTour(model,p,yaw,speed,rate,dt){
  const w=model.userData.rolling;if(!w)return;
  const spin=roll(w,p.x,p.z,yaw,w.radius*model.scale.x);
  const steer=Math.abs(speed)>.15?Math.atan(w.base*rate/speed):0;
  w.steer+=(T.MathUtils.clamp(steer,-.58,.58)-w.steer)*Math.min(1,dt*10);
  for(const o of w.parts)o.rotation.set(spin,o.position.z===w.front?w.steer:0,0,'YXZ');
}
export function tyreMaterial(){
 const c=document.createElement('canvas');c.width=c.height=128;
 const ctx=c.getContext('2d');ctx.fillStyle='#141619';ctx.fillRect(0,0,128,128);ctx.translate(64,64);
 function disc(r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill()}
 disc(56,'#202326');disc(53,'#17191c');disc(43,'#afb5bc');disc(39,'#282c32');
 ctx.fillStyle='#b6bcc1';
 for(let j=0;j<5;j++){ctx.fillRect(-4,0,8,41);ctx.rotate(Math.PI*2/5)}
 disc(12,'#9ca2ab');disc(6,'#3e4248');
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const m=new T.MeshStandardMaterial({map,roughness:.75});
 m.onBeforeCompile=sh=>{
   sh.vertexShader='attribute vec2 axleYZ; attribute vec2 wheelCS;\n'+sh.vertexShader
     .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
       mat2 wheelRot=mat2(wheelCS.x,wheelCS.y,-wheelCS.y,wheelCS.x);
       objectNormal.yz=wheelRot*objectNormal.yz;`)
     .replace('#include <begin_vertex>',`#include <begin_vertex>
       transformed.yz=axleYZ+wheelRot*(position.yz-axleYZ);`);
 };
 return m;
}
export function prepareTyres(g,centres){
 const {position:p,normal:n}=g.attributes,axle=new Float32Array(p.count*2),uv=new Float32Array(p.count*2);
 const count=p.count/centres.length;
 for(let i=0;i<p.count;i++){
   const [r,z]=centres[Math.floor(i/count)];
   axle[i*2]=r;axle[i*2+1]=z;
   if(Math.abs(n.getX(i))>.9){
     uv[i*2]=.5+(p.getZ(i)-z)/r*.5;uv[i*2+1]=.5+(p.getY(i)-r)/r*.5;
   }
 }
 g.setAttribute('axleYZ',new T.BufferAttribute(axle,2));g.setAttribute('uv',new T.BufferAttribute(uv,2));
}
