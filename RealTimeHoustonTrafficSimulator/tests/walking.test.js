import test from 'node:test';
import assert from 'node:assert/strict';
import {houstonDay,twilight,facingSun} from '../src/render/twilight.js';
import {nearestWalk,nextWalk} from '../src/walk.js';
test('Houston solar date and seasonal offset when UTC has already rolled over',()=>{
  assert.deepEqual(houstonDay(new Date('2027-01-01T01:00Z')),{doy:365,off:-6});
  assert.deepEqual(houstonDay(new Date('2026-06-02T01:00Z')),{doy:152,off:-5});
});
test('warmth is directional and fades with rain, altitude and low cloud',()=>{
  assert.equal(facingSun(-30,0,1,0),0);
  assert.equal(facingSun(30,0,1,0),1);
  assert.equal(twilight(0,0,0),1);
  for(const args of [[0,1,0],[0,0,1],[.4,0,0],[-.2,0,0]])assert.equal(twilight(...args),0);
});
const street=(from,to,a)=>({sign:1,hw:4,from,to,f:{walks:[a]}});
test('walk snaps to concrete, interpolating curb height and ignoring roads without paths',()=>{
 const a=street(1,2,[0,.2,0,20,.4,0]);
 const w=nearestWalk([{sign:1,f:{}},a],{x:10,z:3},10);
 assert.equal(w.pos.x,10);assert.equal(w.pos.z,0);assert.ok(Math.abs(w.pos.y-.3)<.001);
 assert.equal(nearestWalk([a],{x:100,z:0},20),null);
});
test('walking connects shared nodes in reverse too and rejects disconnected or raised segments',()=>{
 const a=street(1,2,[0,0,0,20,0,0]),b=street(3,2,[21,0,22,21,0,1]);
 const p={x:20,y:0,z:0},path={c:a,dir:3,yaw:Math.PI/2};
 assert.equal(nextWalk([a,b],path,p,0).dir,-3);
 b.to=4;assert.equal(nextWalk([a,b],path,p,0),null);
 b.to=2;b.f.walks[0][4]=4;assert.equal(nextWalk([a,b],path,p,0),null);
});
import {people,pedestrian} from '../src/people.js';
test('all walkers have valid batched geometry, moving joints and a local night fill',()=>{
 for(const [i] of people.entries()){
   const w=pedestrian(i);
   w.animate(1,1,4,1);
   assert.ok(w.skin.emissive.r>0);
   let draws=0;
   w.root.traverse(o=>{
     if(!o.geometry)return;
     draws++;
     o.geometry.computeBoundingSphere();
     assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
   });
   assert.ok(draws>0&&draws<50);
 }
});
import {walkDrone} from '../src/walk-camera.js';
import {PerspectiveCamera,Vector3} from 'three';
test('walking drone keeps subject in view through bends, zoom and obstruction',()=>{
 let wall=false;
 const drone=walkDrone(()=>wall),camera=new PerspectiveCamera(55,1,.1,500),p=new Vector3();
 for(const mode of ['cinema','trail','orbit']){
   drone.reset();wall=false;
   for(let i=0;i<720;i++){
     if(i===100)drone.zoom(1.25);
     if(i===400)wall=true;
     p.z+=.03;
     drone.frame(camera,p,i>200?3.13:-3.13,1/30,mode,true);
     camera.updateMatrixWorld();
     const center=p.clone();center.y=1;center.project(camera);
     assert.ok(Math.abs(center.x)<.6&&Math.abs(center.y)<.6);
     if(i>500)assert.ok(Math.hypot(camera.position.x-p.x,camera.position.z-p.z)<1);
   }
 }
});
import {localSound} from '../src/ambient.js';
import {approach,guideLine} from '../src/foot-guide.js';
import {flightCrew} from '../src/crew.js';
import {makeTrafficHeavy} from '../src/render/traffic-heavy.js';
import {Vector3 as Point} from 'three';
test('location and daylight switch sound profiles',()=>{
 assert.equal(localSound(0,0,true,0),'city');
 assert.equal(localSound(-20500,20500,false,0),'quiet');
 assert.equal(localSound(-20500,20500,true,0),'suburb');
 assert.equal(localSound(0,0,true,.9),'rain');
});
test('walk back from a connected sidewalk and count down to destination',()=>{
 const r=approach({pos:new Point(5,0,0),i:3,dir:3,a:[0,0,0,30,0,0,80,0,0],c:{name:'Main'}},[],()=>null);
 assert.equal(r.total,75);assert.equal(r.legs.at(-1).to.x,5);
 assert.match(guideLine(r.legs,0,50,1,false),/0.05 mi left .*ETA/);
});
test('airliner crew and traffic occupancy',()=>{
 assert.match(flightCrew(1,true),/First officer/);
 assert.doesNotMatch(flightCrew(1,false),/First officer/);
 for(const id of ['bus','box','school','semi'])makeTrafficHeavy(id).traverse(m=>{
   if(m.isMesh)assert.ok(m.material&&m.geometry.attributes.position.count);
 });
});
import {fromLocation} from '../src/foot-guide.js';
import {bicycle} from '../src/cycle.js';
import {makeTourCar} from '../src/tour.js';
import {pedestrian as actor} from '../src/people.js';
test('GPS path begins at the starting projection and reaches a connected second street',()=>{
 const c={from:1,to:2,f:{walks:[[0,0,0,40,0,0]]}};
 const d={from:2,to:3,f:{walks:[[42,0,0,42,0,70]]}};
 const p=nearestWalk([c],new Point(13,0,0),40);
 const route=fromLocation(p,[c,d],{x:42,z:50});
 assert.equal(route.total,79);assert.equal(route.distance,0);
 assert.equal(route.legs.filter(l=>l.joining).length,1);
});
test('bike pose, bag and wheels stay finite',()=>{
 const m=actor(2,'waves'),ride=bicycle(m);
 m.pack.color.set('#ec4979');
 for(let i=0;i<12;i++)ride(i*.45,.45);
 m.root.updateMatrixWorld(true);
 m.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
});
test('seats adjust by body type and replace old drivers',t=>{
 t.after(()=>{delete globalThis.document});
 const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},createRadialGradient:()=>({addColorStop(){}}),fillRect(){}};
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 for(const style of ['sedan','van','jeep','cyber']){
  const {seat,cabin}=makeTourCar(0x234567,style).userData;
  const n=cabin.children.length;
  seat(true,.3,.5,1);seat(true,0,1,2);
  assert.equal(cabin.children.length,n+1);
  assert.ok(cabin.position.y>(style==='van'?.45:-.1));
 }
});
test('outfit materials are independent and follow animated joints',()=>{
 const variants=[['runner','jeans','studio'],['boot','cargo','compact'],['slip','joggers','buds'],['high','relaxed','studio']];
 for(const [shoeStyle,pantsStyle,audioStyle] of variants){
   const m=actor(8,'fade',{shoeStyle,pantsStyle,audioStyle,shoeColor:'#ffffff',pantsColor:'#ffffff',audioColor:'#ffffff'});
   m.shoeColor.color.set('#ff9966');
   assert.equal(m.pantsColor.color.getHexString(),'ffffff');
   assert.equal(m.audioColor.color.getHexString(),'ffffff');
   assert.ok(m.phones.children.some(o=>o.material===m.audioColor));
   for(const leg of m.limbs){
     assert.ok(leg.foot.children.some(o=>o.material===m.shoeColor));
     assert.ok(leg.knee.children.some(o=>o.material===m.pantsColor));
   }
   m.animate(1,1,1,0);bicycle(m)(3,.8);m.root.updateMatrixWorld();
   m.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
 }
});
