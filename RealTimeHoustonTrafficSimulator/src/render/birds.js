import * as T from 'three';
export function createBirds(scene){
 const g=new T.BufferGeometry(),a=new T.BufferAttribute(new Float32Array(9*2*2*9),3).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',a);
 const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,color:0x43474b}));
 m.visible=false;m.frustumCulled=false;scene.add(m);
 return (x,z,t,on)=>{
   if(!(m.visible=on))return;
   if(Math.hypot(x-m.position.x,z-m.position.z)>115||!m.position.y)m.position.set(x,28,z);
   let j=0;
   for(let i=0;i<9;i++){
     const u=t*.21+i*.084,b=Math.cos(u),c=Math.sin(u),r=37+i%4*2,X=b*r,Z=c*r,Y=i%3+2*Math.sin(u+i),flap=.21*Math.sin(24*t+i)*Math.max(0,Math.sin(t+i*.22));
     for(let s=-1;s<=1;s+=2){
       const p=X+s*b*.34,q=Z+s*c*.34;
       a.setXYZ(j++,X+c*.28,Y,Z-b*.28);a.setXYZ(j++,X-c*.17,Y,Z+b*.17);a.setXYZ(j++,p,Y+.09+flap*.4,q);
       a.setXYZ(j++,p,Y+.09+flap*.4,q);a.setXYZ(j++,X+c*.28,Y,Z-b*.28);a.setXYZ(j++,X+s*b*.67+c*.2,Y+flap,Z+s*c*.67-b*.2);
     }
   }
   a.needsUpdate=true;
 };
}
