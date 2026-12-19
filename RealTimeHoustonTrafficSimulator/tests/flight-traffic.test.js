import test from 'node:test';
import assert from 'node:assert/strict';
import {flightTraffic} from '../src/core/flight-traffic.js';
import {photoAction} from '../src/core/photo-keys.js';
import {createHoustonTraffic} from '../src/render/houston-traffic.js';
const tour={active:true,state:{kind:'plane',p:{x:0,z:0,y:0},hd:0}};
test('moving road traffic through takeoff, approach, and the old cutoff',()=>{
 const pts=[-1100,0,0,0,1100,0];
 const net=[{r:{h:'motorway',w:14,l:3,o:1},cy:.16,f:{n:3,pts,nx:[0,0,0],nz:[1,1,1],m:[1,1,1],cum:[0,1100,2200]}}];
 const T=createHoustonTraffic({net,rand:()=>.35,env:{cong:()=>({cong:0}),headway:()=>2},mkCar:()=>({len:5})});
 for(const h of [2,89,91,250,600,1200,650,120,10]){
  tour.state.p.y=h;
  const f=flightTraffic(tour,45,false);
  assert.ok(f.visible);
  const cars=new Map();
  for(let i=0;i<2;i++){
   T.tick(.05,f.x,f.z,f.radius*.6);
   let moved=0;
   T.forEach(car=>{if(cars.has(car)&&car._px!==cars.get(car))moved++;cars.set(car,car._px)},.05,{cx:f.x,cz:f.z,r2:f.radius*f.radius});
   if(i)assert.ok(moved>0);
  }
 }
 tour.state.p.y=2000;
 assert.equal(flightTraffic(tour,60,false).visible,false);
 assert.equal(flightTraffic({active:false},60,false),null);
});
test('photo controls work after selecting a resolution and keep steering separate',()=>{
 const target={id:'stillSize',tagName:'SELECT',closest:()=>null};
 assert.equal(photoAction({target,code:'Period',key:'>'},true),'next');
 assert.equal(photoAction({target,code:'Comma',key:'Unidentified'},true),'prev');
 assert.equal(photoAction({key:'ArrowLeft'},true,true),'prev');
 assert.equal(photoAction({key:'ArrowRight'},true,false),undefined);
 assert.equal(photoAction({key:'ArrowRight',target},true,true),undefined);
});
