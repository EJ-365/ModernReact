import * as T from 'three';
/* Sky birds in one draw call. Real birds do not all fly in one ring: some fly alone, some in pairs or
   threes, some in a larger loose flock. Each unit has its own circuit, height, speed and direction;
   flock members trail the leader in a loose V with their own bob and wing phase. */
const UNITS=[
 /* size, orbit radius, centre x/z, angular speed (sign = direction), height, phase */
 [1,31,-58,22,.26,24,0.4],[1,52,64,-40,-.17,41,2.1],[1,24,12,74,.33,18,4.4],[1,70,-20,-66,.12,55,5.3],
 [2,44,40,36,-.2,30,1.2],[3,38,-44,-30,.22,34,3.3],
 [7,58,0,0,.15,38,0],[5,47,26,-12,-.19,47,2.7],
];
const COUNT=UNITS.reduce((n,u)=>n+u[0],0);
export function createBirds(scene){
 const g=new T.BufferGeometry(),a=new T.BufferAttribute(new Float32Array(COUNT*12*3),3).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',a);
 const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,color:0x43474b}));
 m.visible=false;m.frustumCulled=false;scene.add(m);
 return (x,z,t,on)=>{
   if(!(m.visible=on))return;
   if(Math.hypot(x-m.position.x,z-m.position.z)>115||!m.position.y)m.position.set(x,0,z);
   let j=0,id=0;
   for(const [n,r,ox,oz,w,h,ph] of UNITS){
     /* the circuit breathes in and out so a unit never traces the same circle twice */
     const u=t*w+ph,R=r*(1+.18*Math.sin(t*.07+ph*3)),dir=Math.sign(w);
     const cu=Math.cos(u),su=Math.sin(u),fx=-su*dir,fz=cu*dir,rx=fz,rz=-fx;
     for(let i=0;i<n;i++,id++){
       /* loose V: alternate sides behind the leader, wider and further back with rank, never a rigid lattice */
       const rank=(i+1)>>1,side=i&1?1:-1,wob=Math.sin(t*.6+id*1.7);
       const back=i?rank*(2.1+.5*Math.sin(id*2.3))+.5*wob:0,out=i?side*rank*(1.5+.4*Math.cos(id*1.9))+.4*Math.cos(t*.5+id):0;
       const X=ox+cu*R-fx*back+rx*out,Z=oz+su*R-fz*back+rz*out;
       const Y=h+1.6*Math.sin(t*.31+id*1.3)+(i?.5*Math.sin(t*.9+id):0);
       /* flap in bursts, glide between them; solo birds glide longer */
       const burst=Math.max(0,Math.sin(t*(n===1?.55:.9)+id*1.37)),flap=.24*Math.sin((21+id%5)*t+id*2.1)*burst;
       for(let s=-1;s<=1;s+=2){
         const px=X+s*rx*.34,pz=Z+s*rz*.34,py=Y+.09+flap*.4;
         a.setXYZ(j++,X+fx*.28,Y,Z+fz*.28);a.setXYZ(j++,X-fx*.17,Y,Z-fz*.17);a.setXYZ(j++,px,py,pz);
         a.setXYZ(j++,px,py,pz);a.setXYZ(j++,X+fx*.28,Y,Z+fz*.28);a.setXYZ(j++,X+s*rx*.67-fx*.2,Y+flap,Z+s*rz*.67-fz*.2);
       }
     }
   }
   a.needsUpdate=true;
 };
}
