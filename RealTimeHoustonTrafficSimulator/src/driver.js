import * as T from 'three';
import {pedestrian} from './people.js';

export function driverSeat(cabin,wheel,tint){
 let person,arms,current;
 const down=new T.Vector3(0,-1,0),elbow=new T.Vector3(),target=new T.Vector3();
 const neutral=tint.opacity,dir=new T.Vector3(),inverse=new T.Quaternion();
 function update(on,steer,night,index=1){
   if(!on){if(person)person.root.visible=false;tint.opacity=neutral;return}
   if(person&&index!==current){
     person.root.removeFromParent();
     const mats=new Set();
     person.root.traverse(o=>{if(o.isMesh){o.geometry.dispose();mats.add(o.material)}});
     mats.forEach(m=>m.dispose());person=null;
   }
   if(!person){
     current=index;
     person=pedestrian(index);
     const {root,hips,body,limbs,hat,bag,phones}=person;
     hat.visible=bag.visible=phones.visible=false;
     root.children.find(c=>c.isMesh).visible=false;
     root.scale.setScalar(.857);
     hips.position.set(0,0,0);
     root.position.set(wheel.position.x,.665,wheel.position.z-.47);
     cabin.add(root);
     arms=limbs;
     for(const {hip,knee} of arms){hip.rotation.x=-1.48;knee.rotation.x=1.13}
     for(const {s,elbow:hand} of arms){
       const finger=new T.CapsuleGeometry(.011,.045,3,7);
       for(let i=0;i<4;i++){
         const grip=new T.Mesh(finger,person.skin);
         grip.position.set(-s*.019,-.321+(i-1.5)*.005,(i-1.5)*.019);
         grip.rotation.z=-s*1.16;hand.add(grip);
       }
     }
     const belt=new T.Mesh(new T.BoxGeometry(.047,.524,.013),new T.MeshStandardMaterial({color:0x23262b}));
     belt.position.set(.02,.251,.132);belt.rotation.z=-.61;body.add(belt);
     body.rotation.x=-.065;
   }
   person.root.visible=true;tint.opacity=.175;
   const angle=T.MathUtils.clamp(steer,-.58,.58);
   wheel.rotation.z=angle;
   person.head.rotation.y=angle*.18;
   for(const {s,arm,elbow:lower} of arms){
     const a=(s>0?.095:Math.PI-.095)+angle;
     // Solve in torso coordinates. Keep the wrist on the tilted wheel rim.
     target.set(.18*Math.cos(a),.385+.18*Math.sin(a)*Math.cos(wheel.rotation.x),.47+.18*Math.sin(a)*Math.sin(wheel.rotation.x));
     target.divideScalar(.857).applyAxisAngle(X,.065);
     elbow.copy(arm.position).lerp(target,.47);elbow.y-=.117;elbow.x+=s*.04;
     const d=elbow.distanceTo(arm.position);
     arm.quaternion.setFromUnitVectors(down,dir.copy(elbow).sub(arm.position).normalize());
     arm.scale.setScalar(d/.297);
     lower.quaternion.setFromUnitVectors(down,dir.copy(target).sub(elbow).normalize()).premultiply(inverse.copy(arm.quaternion).invert());
     lower.scale.setScalar(target.distanceTo(elbow)/(.31*arm.scale.x));
   }
   person.skin.emissive.copy(person.skin.color).multiplyScalar(.14+.62*night);
   person.fabric.emissive.copy(person.fabric.color).multiplyScalar(.1+.38*night);
 }
 return update;
}
const X=new T.Vector3(1,0,0);
export const grips='<g class="grips" pointer-events="none"><defs><linearGradient id="gripTone"><stop stop-color="#553024"/><stop offset=".56" stop-color="#a76546"/><stop offset="1" stop-color="#6c392a"/></linearGradient></defs>'+[-1,1].map(s=>'<g transform="scale('+s+' 1)"><path fill="#243852" d="M184 165L118 50L150 29L238 150Z"/><path fill="url(#gripTone)" d="M153 38L125 56L105 15Q94 1 99 -18L105 -34Q116 -48 137 -37Q150 -30 145 -5L141 8Z"/><path fill="#ac7053" d="M112 7Q94 -1 94 -19Q98 -28 105 -17L119 -7Z"/><path stroke="#583026" fill="none" d="M115 -32L139 -28M115 -23L140 -19M118 -14L139 -10"/></g>').join('')+'</g>';

// Same vehicle-relative world transform as tour-gps. Only draw nearby streets.
export function dashboardStreets(traffic,p,heading,speed){
 const span=Math.max(105,Math.min(460,speed*12)),scale=60/span;
 const fx=Math.sin(heading),fz=Math.cos(heading);
 let lines='',budget=600;
 const seen=new Set();
 for(const c of traffic?.streetsNear?.(p.x,p.z,span*1.6)??traffic?.nearby?.(p.x,p.z,Math.min(400,span*1.5))??[]){
   if(seen.has(c.f))continue;
   seen.add(c.f);
   const a=c.f.pts;
   let drawing=false;
   for(let i=2;i<a.length;i+=2){
     const x=a[i-2]-p.x,z=a[i-1]-p.z,u=a[i]-p.x,v=a[i+1]-p.z;
     if(Math.min(x,u)>span*1.6||Math.max(x,u)<-span*1.6||Math.min(z,v)>span*1.6||Math.max(z,v)<-span*1.6){drawing=false;continue}
     if(!drawing)lines+='M'+Math.round(50+(z*fx-x*fz)*scale)+' '+Math.round(68-(x*fx+z*fz)*scale);
     lines+='L'+Math.round(50+(v*fx-u*fz)*scale)+' '+Math.round(68-(u*fx+v*fz)*scale);
     drawing=true;
     if(--budget<=0)return lines;
   }
 }
 return lines;
}
