import test from 'node:test';
import assert from 'node:assert/strict';
import {requestGraphics} from '../src/core/graphics.js';
import {clearPiers} from '../src/render/pier-clearance.js';
import {parkingRoute} from '../src/route/houston-parking.js';
import {roll,rollTour} from '../src/render/rolling.js';
import {makeTourCar} from '../src/tour.js';
import {makeTrafficHeavy} from '../src/render/traffic-heavy.js';
import {createDetailedTraffic} from '../src/render/traffic-detailed.js';
import * as T from 'three';
test('WebGL retries only on the same canvas with lighter settings and stops on success',async()=>{
 const gl={isContextLost:()=>false},calls=[],wait=[];
 const canvas={getContext:(kind,o)=>{calls.push(o.antialias);return calls.length===2?gl:null}};
 assert.equal(await requestGraphics(canvas,true,d=>wait.push(d)),gl);
 assert.deepEqual(calls,[true,false]);assert.deepEqual(wait,[900]);
 let n=0;
 assert.equal(await requestGraphics({getContext(){n++;return null}},false,()=>{}),null);
 assert.equal(n,3);
});
test('keep elevated supports off the lower road including shoulders',()=>{
 const roads=[{f:{pts:[0,-90,0,90],n:2},r:{w:8},cy:.12}];
 assert.deepEqual(clearPiers([[0,0,7,0,24],[3,0,8,0,6],[12,0,8,0,6]],roads),[[-7.4399999999999995,7.4399999999999995],[],[0]]);
});
test('blocked approach continues onto a connected road for parking',()=>{
 const path=[0,60].map(x=>({x,z:0,s:x,y:.3,h:'residential'}));
 const road={h:'residential',sign:1,y0:.3,laneW:3,hw:3.6,f:{n:2,pts:[60,0,140,0],nx:[0,0],nz:[1,1],m:[1,1]}};
 const parked=parkingRoute(path,[road],x=>x<65);
 assert.ok(parked.at(-1).parking&&parked.at(-1).x>65&&parked.at(-1).z>5);
 assert.equal(parkingRoute(path,[road],()=>true),path);
});
test('wheel phase stops, reverses and ignores teleportation',()=>{
 const v={};
 for(const [x,z,a] of [[0,0,0],[0,.5,1],[0,.5,1],[2,.5,1],[2,0,0],[2,150,0]])assert.equal(roll(v,x,z,0,.5),a);
});
test('tour steering and instanced rolling wheels',()=>{
 const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
 const dt=createDetailedTraffic(new T.Scene(),{sedan:{cap:2,build:()=>makeTourCar(0xffffff,'sedan',false)},bus:{cap:2,build:()=>makeTrafficHeavy('school')}});
 for(const [name,s] of Object.entries(dt.sets)){
   const v={_px:0,_pz:0,_hd:0};
   for(const z of [0,s.radius]){v._pz=z;dt.begin();dt.add(name,new T.Matrix4(),0xffffff,null,null,v);dt.end()}
   assert.ok(Math.abs(s.spin.getY(0)-Math.sin(1))<1e-6);
 }
 const model=makeTourCar(0xffffff,'pickup',true),w=model.userData.rolling;
 rollTour(model,{x:0,z:0},0,4,.3,.1);rollTour(model,{x:0,z:w.radius},0,4,.3,.1);
 assert.equal(w.parts.filter(p=>p.rotation.y>0).length,2);
 assert.ok(w.parts.every(p=>p.rotation.x===1));
 }finally{delete globalThis.document}
});
