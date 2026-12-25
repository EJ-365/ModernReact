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
/* One coloured piece: a box, optionally narrowed toward the roof (top) and raked front/back, or a wheel. */
function piece(geo,col){
 const rgb=new T.Color(col),n=geo.attributes.position.count,colors=new Float32Array(n*3);
 for(let i=0;i<n;i++){colors[i*3]=rgb.r;colors[i*3+1]=rgb.g;colors[i*3+2]=rgb.b}
 geo.setAttribute('color',new T.BufferAttribute(colors,3));return geo;
}
function slab(x,y,z,w,h,d,col,top=1,front=0,back=0){
 const geo=new T.BoxGeometry(w,h,d),p=geo.attributes.position;
 for(let i=0;i<p.count;i++)if(p.getY(i)>0){p.setX(i,p.getX(i)*top);p.setZ(i,p.getZ(i)>0?p.getZ(i)-front:p.getZ(i)+back)}
 geo.translate(x,y,z);geo.computeVertexNormals();return piece(geo,col);
}
function wheel(x,z,r){
 const tyre=new T.CylinderGeometry(r,r,.24,10).rotateZ(Math.PI/2).translate(x,r,z);
 const hub=new T.CylinderGeometry(r*.56,r*.56,.26,8).rotateZ(Math.PI/2).translate(x,r,z);
 return [piece(tyre,0x17181a),piece(hub,0xb4b8bc)];
}
function join(list){const g=mergeGeometries(list.map(a=>a.index?a.toNonIndexed():a));for(const a of list)a.dispose();return g}
/* Near-camera parked vehicles: sedan, SUV and pickup, each as a painted shell plus one fixed-colour trim mesh
   (glass, wheels with hubs, grille, bumpers, head and tail lights, mirrors). Front is +z. */
function carKit(style){
 const W=0xffffff,GLASS=0x1c2a35,DARK=0x1d2023,HEAD=0xf7ecd0,TAIL=0xa62a26;
 const c=[
  {w:1.8,len:4.5,by:.36,bh:.5,cab:[-.25,2.5,.52,.86,.62,.55],r:.32,ax:1.42},
  {w:1.92,len:4.75,by:.42,bh:.66,cab:[-.3,3.15,.62,.9,.5,.2],r:.37,ax:1.48},
  {w:1.98,len:5.5,by:.46,bh:.66,cab:[.55,2.05,.62,.9,.42,.12],r:.39,ax:1.78},
 ][style];
 const [cz,cl,ch,taper,rakeF,rakeB]=c.cab,top=c.by+c.bh,hl=c.len/2,body=[],trim=[];
 body.push(slab(0,c.by+c.bh/2,0,c.w,c.bh,c.len,W,.97,.06,.04));
 /* hood drops a little toward the nose */
 body.push(slab(0,top+.03,(cz+cl/2+hl)/2-.02,c.w*.93,.07,hl-(cz+cl/2)-.1,W,.96,.12,0));
 /* glasshouse in trim, painted roof and pillars on top of it */
 trim.push(slab(0,top+ch/2,cz,c.w*.95,ch,cl,GLASS,taper,rakeF,rakeB));
 body.push(slab(0,top+ch+.02,cz+(rakeB-rakeF)/2,c.w*.95*taper,.06,cl-rakeF-rakeB,W));
 for(const s of [-1,1]){
  body.push(slab(s*c.w*.455,top+ch/2,cz+(rakeB-rakeF)/2*.4,.07,ch,.12,W,taper));
  trim.push(slab(s*(c.w/2+.09),top+.12,cz+cl/2-rakeF-.1,.16,.11,.09,DARK));
  trim.push(slab(s*c.w*.33,c.by+c.bh*.68,hl+.005,c.w*.26,.13,.05,HEAD),slab(s*c.w*.35,c.by+c.bh*.72,-hl-.005,c.w*.22,.12,.05,TAIL));
  for(const a of [-1,1])trim.push(...wheel(s*(c.w/2-.1),a*c.ax,c.r));
 }
 trim.push(slab(0,c.by+c.bh*.42,hl+.004,c.w*.5,.2,.05,DARK),slab(0,c.by+.06,hl-.02,c.w*.98,.16,.14,DARK),slab(0,c.by+.06,-hl+.02,c.w*.98,.16,.14,DARK));
 if(style===2){
  /* open bed: dark floor sunk between the painted bed rails */
  const b0=-hl+.12,b1=cz-cl/2-.06;
  trim.push(slab(0,top+.012,(b0+b1)/2,c.w-.3,.02,b1-b0,0x26292c));
  for(const s of [-1,1])body.push(slab(s*(c.w/2-.08),top+.1,(b0+b1)/2,.12,.2,b1-b0,W));
  body.push(slab(0,top+.1,b0,c.w-.06,.2,.1,W));
 }
 return [join(body),join(trim)];
}
let kit,kits;
const PAINT=[0xf1eee8,0xf1eee8,0xe2dfdc,0x535c63,0xacb2b6,0xacb2b6,0x22344a,0x16181b,0x16181b,0x36383e,0x8f302b,0x888780,0x2f4a66,0x6b1f24,0xb9a98c,0x3d4a3a];
/** Parked vehicles. With a view centre (cx,cz), cars within `near` use the detailed models and the rest keep the cheap box model. */
export function parkedCars(list,cx,cz,near=230){
 if(!list.length)return null;
 if(!kit){
   const trim=[[0,.97,0,1.68,.69,2.54,0x293b48],[0,.29,0,1.6,.22,4.1,0x23272b]];
   for(const sign of [-1,1]){
     for(const axle of [-1,1])trim.push([sign*.85,.32,axle*1.43,.23,.61,.62,0x232326]);
     trim.push([sign*.59,.61,2.21,.46,.16,.045,0xf7e8c9],[sign*.58,.67,-2.21,.48,.16,.045,0x9c3431]);
   }
   kit=[parts([[0,.59,0,1.82,.59,4.4,0xffffff],[0,1.35,0,1.61,.13,2.35,0xffffff],[0,1.05,0,1.71,.56,.13,0xffffff]]),parts(trim),parts([[0,-.11,0,2.83,.19,6.92,0x595959],[0,-.008,3.36,2.57,.02,.09,0xe9decc]])];
   kits=[0,1,2].map(carKit);
 }
 const root=new T.Group(),m=new T.Matrix4(),v=new T.Vector3(),col=new T.Color();
 /* group 0-2 = detailed sedan / SUV / pickup, 3 = far box model */
 const groups=[[],[],[],[]],all=cx==null;
 for(const car of list){
   const q=hash(car.x,car.z);
   groups[!all&&Math.hypot(car.x-cx,car.z-cz)<near?(q<.42?0:q<.74?1:2):3].push(car);
 }
 const add=(geo,cars,paint,tall)=>{
   const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial({vertexColors:true}),cars.length);
   mesh.userData.parked=true;
   cars.forEach(({x,y,z,r},i)=>{
     const q=hash(z,x),scale=paint===2?1:.96+q*.07;
     m.makeRotationY(r).scale(v.set(scale,tall&&q>.62?1.16:paint===2?1:scale,scale)).setPosition(x,y,z);
     mesh.setMatrixAt(i,m);
     if(!paint)mesh.setColorAt(i,col.setHex(PAINT[Math.floor(q*PAINT.length)]));
   });
   mesh.computeBoundingSphere();root.add(mesh);
 };
 groups.forEach((cars,g)=>{
   if(!cars.length)return;
   if(g<3){add(kits[g][0],cars,0);add(kits[g][1],cars,1)}
   else{add(kit[0],cars,0,true);add(kit[1],cars,1,true)}
 });
 if(list[0].curb)add(kit[2],list,2);
 root.name='Stationary parking';return root;
}

// Test the centre plus nose and tail against crossing streets and access roads.
export function clearBay({x,z,r,y},paved){
 if(!paved)return true;
 const dx=Math.sin(r)*2.3,dz=Math.cos(r)*2.3;
 return !paved(x,z,y)&&!paved(x+dx,z+dz,y)&&!paved(x-dx,z-dz,y);
}
