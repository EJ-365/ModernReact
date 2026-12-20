import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createMidway} from '../src/render/aquarium.js';
import {makeTourCar} from '../src/tour.js';
import {roadPaint} from '../src/render/road-paint.js';
import {indexTranStarCorridorTimes} from '../src/feeds/transtar-corridor-index.js';
test('midway turns upright cabins and stops updating beyond visibility',()=>{
 const {root,cabins,update}=createMidway((lat,lon)=>({x:(lon+95.36816)*96000,z:(29.7638-lat)*111000}));
 const m=new T.Matrix4();cabins.getMatrixAt(0,m);const x=m.elements[12];
 update(32,1);cabins.getMatrixAt(0,m);
 assert.ok(x>10&&Math.abs(m.elements[12]+x)<.001);
 for(let i=0;i<cabins.count;i++){cabins.getMatrixAt(i,m);assert.equal(m.elements[5],1);assert.ok(m.elements[13]>3)}
 const v=cabins.instanceMatrix.version;
 update(42,1,new T.Vector3(5000,0,0));assert.equal(root.visible,false);assert.equal(cabins.instanceMatrix.version,v);
});
test('HOV diamonds only for dedicated single lane',()=>{
 const r={h:'motorway',o:1,l:1,w:6.7,n:'Gulf Freeway HOV'};
 assert.deepEqual(roadPaint(r),[3.35,1,3.25]);
 assert.equal(roadPaint({...r,n:'Gulf Freeway'})[2],3);
 assert.equal(roadPaint({...r,l:3})[2],3);
});
test('vehicle profiles have distinct body lengths and working lamps',()=>{
 const sizes=new Set();
 for(const id of ['charger','challenger','raptor','cyber']){
 const g=makeTourCar(0x767777,id,false);
 assert.ok(g.userData.lampHead&&g.userData.lampTail);
 const box=new T.Box3().setFromObject(g);
 sizes.add(box.max.z-box.min.z);
 }
 assert.equal(sizes.size,4);
});
test('corridor report retains publication time across polls',()=>{
 const corridorTimes=new Map(),pub=new Date(Date.now()-60000).toUTCString();
 indexTranStarCorridorTimes([{title:'Test freeway',pub,desc:'12 minutes'}],{corridorTimes,corridors:[{id:'test',toDt:true,tsIn:/Test/}],travelSign:()=>1,saneMinutes:()=>12,applyPad:()=>12});
 assert.equal([...corridorTimes.values()][0].at,Date.parse(pub));
});
