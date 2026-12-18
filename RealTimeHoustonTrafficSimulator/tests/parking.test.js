import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {surfaceBays,curbBays,parkedCars} from '../src/render/parking.js';
import {liveOak} from '../src/render/live-oak.js';
import {uptown,streetOaks} from '../src/render/uptown.js';
const roads=key=>JSON.parse(readFileSync('public/data/houston/tiles/minor/'+key+'.json')).roads;
test('boulevard and neighborhood trees share the same textured suburban geometry with trunks',()=>{
 const mesh=uptown(roads('-3_0'));
 const trees=streetOaks(mesh.userData.oakLocations);
 for(const rows of [trees,uptown(roads('0_0'),false)]){
  assert.equal(rows.geometry,liveOak().geo);assert.equal(rows.material,liveOak().mat);
  assert.equal(rows.children[0].count,rows.count);
 }
});
test('surface cars sit in striped bays outside central aisles and island holes',()=>{
 const poly=[[0,0,112,0,112,87,0,87],[28,17.4,56,17.4,56,52.2,28,52.2]];
 const inside=(p,x,z)=>x>=p[0]&&z>=p[1]&&x<=p[4]&&z<=p[5];
 const cars=surfaceBays(poly,0,inside);
 assert.ok(cars.length>20);
 assert.deepEqual(cars,surfaceBays(poly,0,inside));
 assert.ok(surfaceBays(poly,0,inside,true).length<cars.length);
 for(const {x,z} of cars){
   assert.ok(Math.abs(x/2.8%1-.5)<1e-5);
   assert.ok(Math.abs(z-17.4*Math.round(z/17.4))<3);
   assert.ok(!inside(poly[1],x,z));
 }
 assert.equal(parkedCars(cars).children.length,2);
});
test('parallel bays stay outside travel lanes and away from intersections',()=>{
 const r={n:'Prairie Street',p:[0,0,155,0],w:12,o:1};
 const cars=curbBays([r]);assert.ok(cars.length);
 assert.ok(cars.every(c=>c.x>15&&c.x<140&&c.z>7));
 assert.equal(curbBays([{...r,b:1},{...r,n:'Main Street'}]).length,0);
 assert.ok(curbBays(roads('0_0')).length>0);
});
