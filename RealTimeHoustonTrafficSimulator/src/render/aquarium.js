import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const midway=[
 ['Diving Bell Ferris Wheel',29.7638,-95.36816],
 ['Aquatic Carousel',29.76388,-95.36789],
 ['Lighthouse Dive',29.76404,-95.367924]
];
const tau=2*Math.PI,ivory=0xe8eef1,navy=0x174878,blue=0x1589c0,gold=0xf6b344,aqua=0x32cfcd;
const up=new T.Vector3(0,1,0);
function batch(){
 const pieces=[];
 function part(g,c,x,y,z){
  const geo=g.index?g.toNonIndexed():g;
  if(g!==geo)g.dispose();
  geo.deleteAttribute('uv');geo.translate(x,y,z);
  const color=new T.Color(c),rgb=new Float32Array(geo.attributes.position.count*3);
  for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i);
  geo.setAttribute('color',new T.BufferAttribute(rgb,3));pieces.push(geo);
 }
 const box=(x,y,z,w,h,d,c)=>part(new T.BoxGeometry(w,h,d),c,x,y,z);
 const drum=(x,y,z,a,b,h,c,n=20)=>part(new T.CylinderGeometry(a,b,h,n),c,x,y,z);
 function beam(a,b,r,c){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),axis=end.clone().sub(start);
  const g=new T.CylinderGeometry(r,r,axis.length(),6);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
  part(g,c,...start.lerp(end,.5).toArray());
 }
 function finish(){
  const g=mergeGeometries(pieces);for(const p of pieces)p.dispose();pieces.length=0;
  g.computeBoundingSphere();return g;
 }
 return {part,box,drum,beam,finish};
}
export function createMidway(toWorld){
 const root=new T.Group();root.name='Downtown Aquarium · midway';
 const [origin,round,tower]=midway.map(([,lat,lon])=>toWorld(lat,lon));
 root.position.set(origin.x,.32,origin.z);
 const paint=new T.MeshLambertMaterial({vertexColors:true});
 const led=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
 const mesh=(b,m=paint)=>new T.Mesh(b.finish(),m);
 const base=batch(),rim=batch(),bulbs=batch(),pod=batch(),turn=batch(),drop=batch();
 const radius=13.3,height=16.65,count=18;
 const axle=new T.Group();axle.rotation.y=-.183;root.add(axle);
 base.box(0,.22,0,18,.44,7.6,0x948c7c);
 base.box(0,.59,0,11,.36,6,0x376c87);
 for(const side of [-1,1]){
  for(const foot of [-1,1]){
   base.beam([foot*7.8,.45,side*3.2],[0,height,side*2.45],.32,navy);
   base.beam([foot*6.7,.45,side*3.2],[0,height,side*2.45],.14,blue);
  }
  base.beam([-6.1,4,side*3.04],[6.1,4,side*3.04],.13,blue);
  for(let i=-6;i<=6;i++)base.box(i*.82,1.26,side*2.7,.055,1.06,.055,ivory);
  base.box(0,1.8,side*2.7,10.1,.065,.065,ivory);
  const z=side*1.34;
  for(const r of [radius,radius-1.05,3.2])rim.part(new T.TorusGeometry(r,.104,6,90),ivory,0,0,z);
  for(let i=0;i<count;i++){
   const angle=i*tau/count;
   const pt=(a,r)=>[r*Math.cos(a),r*Math.sin(a),z];
   rim.beam(pt(angle,1),pt(angle,radius),.095,i%2?blue:ivory);
   rim.beam(pt(angle,3.2),pt(angle+tau/count,radius-1.05),.045,ivory);
   rim.beam(pt(angle,radius),pt(angle+tau/count,radius-1.05),.066,blue);
   const tint=[0x53e6ff,0x45a4ff,0xff9c50,0x69efdf,0x967bff,0x46baff][Math.floor(i/3)];
   bulbs.part(new T.TorusGeometry(radius,.079,5,7,tau/count-.018).rotateZ(angle),tint,0,0,z+side*.11);
   bulbs.beam([Math.cos(angle)*2,Math.sin(angle)*2,z+side*.12],[Math.cos(angle)*12,Math.sin(angle)*12,z+side*.12],.048,tint);
  }
  rim.part(new T.CylinderGeometry(1.35,1.35,.45,32).rotateX(Math.PI/2),blue,0,0,side*2.85);
  bulbs.part(new T.TorusGeometry(1.07,.096,6,30),gold,0,0,side*3.11);
 }
 rim.beam([0,0,-3],[0,0,3],.77,navy);
 for(let i=0;i<count;i++){
  const x=Math.cos(i*tau/count)*radius,y=Math.sin(i*tau/count)*radius;
  rim.beam([x,y,-1.34],[x,y,1.34],.093,navy);
 }
 const rotor=mesh(rim);rotor.name='Twin rims and radial trusses';rotor.position.y=height;axle.add(mesh(base),rotor);rotor.add(mesh(bulbs,led));
 pod.drum(0,-1.63,0,1.04,.78,.72,blue,12);
 pod.drum(0,-1.25,0,1.07,1.07,.11,gold,12);
 pod.drum(0,-.86,0,.95,1,.68,0x274b64,12);
 pod.drum(0,-.43,0,.65,1.11,.24,ivory,12);
 pod.drum(0,-.23,0,.29,.67,.2,blue,12);
 for(let i=0;i<6;i++){
  const a=i*tau/6;pod.box(.98*Math.cos(a),-.88,.98*Math.sin(a),.075,.73,.075,ivory);
 }
 for(const s of [-1,1])pod.beam([0,0,s*1.13],[0,-1.5,s*1.03],.064,navy);
 const cabins=new T.InstancedMesh(pod.finish(),paint,count);
 cabins.name='Upright diving bells';cabins.instanceMatrix.setUsage(T.DynamicDrawUsage);
 cabins.boundingSphere=new T.Sphere(new T.Vector3(0,height,0),16);axle.add(cabins);
 const plaza=batch(),cx=round.x-origin.x,cz=round.z-origin.z;
 plaza.drum(cx,.25,cz,5.5,5.65,.5,navy,32);
 plaza.drum(cx,2.7,cz,.75,.75,5,gold);
 for(let i=0;i<16;i++){
  plaza.part(new T.CylinderGeometry(.4,5.8,2,4,1,true,i*tau/16,tau/16),i%2?ivory:blue,cx,5.75,cz);
 }
 plaza.drum(cx,4.69,cz,5.84,5.84,.32,gold,48);
 plaza.drum(cx,6.97,cz,.06,.45,.81,aqua);
 turn.drum(0,.57,0,5.2,5.2,.16,0xbc7957,32);
 for(let i=0;i<12;i++){
  const a=i*tau/12,x=4*Math.cos(a),z=4*Math.sin(a);
  turn.drum(x,2.6,z,.044,.044,4,gold,6);
  turn.part(new T.SphereGeometry(1,10,6).scale(.42,.53,.92).rotateY(-a),[blue,aqua,gold][i%3],x,1.7+.28*Math.sin(3*a),z);
 }
 const carousel=mesh(turn);carousel.position.set(cx,0,cz);root.add(carousel);
 const tx=tower.x-origin.x,tz=tower.z-origin.z;
 plaza.drum(tx,.22,tz,3.35,3.55,.44,navy);
 for(let i=0;i<10;i++)plaza.drum(tx,1.5+i*2.2,tz,1.12,1.12,2.2,i%2?ivory:blue,12);
 plaza.drum(tx,22.4,tz,1.85,1.85,.45,navy);
 plaza.drum(tx,23.4,tz,1,1,1.62,0xffcd72);
 plaza.drum(tx,24.8,tz,.07,1.6,1.26,navy);
 drop.drum(0,0,0,2.53,2.53,.55,blue);
 for(let i=0;i<12;i++)drop.box(2*Math.cos(i*tau/12),.52,2*Math.sin(i*tau/12),.52,.9,.52,gold);
 const lift=mesh(drop);lift.position.set(tx,1,tz);root.add(lift,mesh(plaza));
 const matrix=new T.Matrix4();
 let last=-1;
 function update(seconds,night,camera){
  const d=camera?camera.distanceToSquared(root.position):0;
  root.visible=d<4600**2;
  if(!root.visible)return;
  const detail=d<1200**2;
  carousel.visible=lift.visible=detail;
  if(!detail&&seconds-last<.1)return;
  last=seconds;
  const angle=seconds*tau/64;
  rotor.rotation.z=angle;
  for(let i=0;i<count;i++){
    const a=angle+i*tau/count;
    cabins.setMatrixAt(i,matrix.makeTranslation(radius*Math.cos(a),height+radius*Math.sin(a),0));
  }
  cabins.instanceMatrix.needsUpdate=true;
  led.color.setScalar(.23+.67*night);
  if(detail){
   carousel.rotation.y=-seconds*.22;
   const t=seconds%32;
   const f=T.MathUtils.clamp(t<22?(t-3)/17:1-(t-22)/2.5,0,1);
   lift.position.y=1.1+19.8*f*f*(3-2*f);
  }
 }
 update(0,0);
 return {root,update,cabins,rotor};
}
