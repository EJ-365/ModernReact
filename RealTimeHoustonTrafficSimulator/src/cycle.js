import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export function bicycle(person,prefs={}){
 const {root,hips,body,head,limbs}=person;
 root.scale.setScalar(1);
 const steel=new T.MeshStandardMaterial({color:0xa6b7c5,metalness:.6}),rubber=new T.MeshStandardMaterial({color:0x191e22}),paint=new T.MeshStandardMaterial({color:prefs.frame||0xe36a29});
 const rim=new T.MeshStandardMaterial({color:prefs.rim||0xa6b7c5,metalness:.35});
 person.rim=rim;
 const trail=prefs.bikeStyle==='trail',city=prefs.bikeStyle==='city';
 const tire=trail?.038:city?.027:.019;
 const wheels=[],pedals=[],pieces=new Map(),up=new T.Vector3(0,1,0);
 function add(parent,m,g){
   if(!pieces.has(parent))pieces.set(parent,new Map());
   const map=pieces.get(parent);
   if(!map.has(m))map.set(m,[]);
   map.get(m).push(g.index?g.toNonIndexed():g);
 }
 function bar(parent,m,a,b,r=.019){
   const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p);
   const g=new T.CylinderGeometry(r,r,v.length(),8);
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()));
   add(parent,m,g.translate(...p.lerp(q,.5).toArray()));
 }
 const A=[0,.34,-.55],B=[0,.34,.55],C=[0,.315,0],D=[0,.844,-.174],E=[0,.81,.408],F=[0,.972,.52];
 for(const [a,b] of [[A,C],[A,D],[C,D],[C,E],[B,E],[E,F]])bar(root,paint,a,b,trail?.026:.019);
 bar(root,paint,city?[0,.51,-.064]:trail?[0,.694,-.125]:D,E,trail?.025:.018);
 if(trail)for(const side of [-1,1])bar(root,steel,[side*.056,.34,.55],[side*.056,.62,.465],.017);
 const rack=new T.Group();root.add(rack);person.rack=rack;rack.visible=!!prefs.rack;
 for(const s of [-1,1]){
   bar(rack,steel,[s*.07,.72,-.74],[s*.07,.72,-.35],.011);
   bar(rack,steel,[s*.06,.34,-.55],[s*.07,.72,-.69],.01);
   bar(rack,steel,[s*.07,.72,-.35],[0,.74,-.14],.01);
 }
 for(let i=0;i<5;i++)bar(rack,steel,[-.07,.72,-.74+i*.095],[.07,.72,-.74+i*.095],.009);
 add(rack,paint,new T.BoxGeometry(.105,.039,.02).translate(0,.699,-.74));
 bar(root,rubber,[-.265,.972,.52],[.265,.972,.52]);
 bar(root,rubber,[0,.858,-.24],[0,.858,-.09],.053);
 const helmet=new T.Group();head.add(helmet);
 const shell=new T.MeshStandardMaterial({color:prefs.shell||0x284153,roughness:.39});
 Object.assign(person,{helmet,frame:paint,shell});
 add(helmet,shell,new T.SphereGeometry(1,24,12,0,Math.PI*2,0,1.81).scale(.147,.13,.176).translate(0,.067,-.012));
 add(helmet,rubber,new T.SphereGeometry(1,16,8).scale(.131,.012,.093).translate(0,.062,.105));
 for(const s of [-1,1]){
   bar(helmet,rubber,[s*.12,.047,.05],[s*.061,-.109,.018],.006);
   bar(helmet,rubber,[s*.12,.047,-.075],[s*.061,-.109,.018],.006);
   for(let i=0;i<2;i++)add(helmet,rubber,new T.SphereGeometry(1,10,6).scale(.009,.008,.058).translate(s*(.026+.04*i),.195-.012*i,0));
 }
 person.fitHelmet=on=>{
   helmet.visible=on;
   person.hairGroup.scale.set(on?.9:1,on?.81:1,on?.9:1);
 };
 person.fitHelmet(prefs.helmet!==false);
 for(const s of [-1,1]){
   const w=new T.Group();root.add(w);w.position.set(0,.34,s*.55);wheels.push(w);
   for(const [mat,r,t] of [[rubber,.34-tire,tire],[rim,.34-2*tire,trail?.016:.011]])add(w,mat,new T.TorusGeometry(r,t,8,44).rotateY(Math.PI/2));
   for(let j=0;j<16;j++)bar(w,steel,[0,0,0],[0,(.34-2*tire)*Math.cos(j*Math.PI/8),(.34-2*tire)*Math.sin(j*Math.PI/8)],.003);
   add(w,paint,new T.BoxGeometry(.02,.061,.029).translate(0,.235,0));
   const crank=new T.Group();root.add(crank);crank.position.set(0,.315,0);pedals.push(crank);
   bar(crank,steel,[s*.079,0,0],[s*.079,s*.16,0],.015);
   bar(crank,rubber,[s*.08,s*.16,0],[s*.17,s*.16,0],.016);
 }
 // Mounts share the frame batches, including when lights are off.
 bar(root,steel,[0,.972,.52],[0,.972,.613],.046);
 bar(root,rubber,[0,.972,.551],[0,.972,.608],.052);
 bar(root,steel,[0,.78,-.154],[0,.78,-.30],.014);
 add(root,rubber,new T.BoxGeometry(.116,.056,.041).translate(0,.78,-.303));
 for(const [parent,parts] of pieces)for(const [mat,partsList] of parts)parent.add(new T.Mesh(mergeGeometries(partsList),mat));
 return (meters,night)=>{
   person.animate(0,0,meters,night);
   const t=meters*1.41;
   hips.position.set(0,.977,-.17);hips.rotation.set(0,0,0);body.rotation.set(.46,0,0);head.rotation.set(-.41,0,0);
   for(const w of wheels)w.rotation.x=meters/.34;
   for(const c of pedals)c.rotation.x=t;
   for(const {s,hip,knee,foot,arm,elbow} of limbs){
     const z=.104+s*.16*Math.sin(t),y=.58-s*.16*Math.cos(t);
     const bend=Math.acos(T.MathUtils.clamp((y*y+z*z-.431**2-.412**2)/(2*.431*.412),-1,1));
     hip.rotation.x=-Math.atan2(z,y)-Math.atan2(.412*Math.sin(bend),.431+.412*Math.cos(bend));
     knee.rotation.x=bend;foot.rotation.x=-hip.rotation.x-bend;
     arm.rotation.set(-1.30,0,s*.05);elbow.rotation.x=-.28;
   }
 };
}
