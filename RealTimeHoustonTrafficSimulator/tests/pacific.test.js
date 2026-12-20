import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Scene} from 'three';
import {Drive,buildGraph} from '../src/world/drive.js';
import {matches} from '../src/world/atlas.js';
import {_makeHouseGeos} from '../src/render/houston-land.js';
const cities=JSON.parse(fs.readFileSync('src/world/catalog.json')).cities;
for(const [id,state,abbr,code] of [['honolulu','Hawaiʻi','HI','HNL'],['anchorage','Alaska','AK','ANC']]){
 test(id+' local roads, airport, city search and five minutes of driving',()=>{
  for(const q of [state,abbr,code,id])assert.ok(matches(cities,q,'all').some(c=>c.id===id));
  const c=cities.find(c=>c.id===id);
  assert.ok(c.localOnly&&c.drive);
  const p=JSON.parse(fs.readFileSync('public/data/world/'+id+'.json'));
  assert.ok(p.sea.length&&p.runways.length&&p.apt.code===code);
  const graph=p.roads.map(([cls,,oneway,name,arr])=>{
    let a=0,b=0;
    const pts=arr.map((v,i)=>i%2?(b+=v)*1.1132*Math.cos(c.lat*Math.PI/180):-(a+=v)*1.10574);
    return {pts,oneway,cls,name};
  });
  const d=new Drive({scene:new Scene(),graph,night:0},{x:0,z:0});
  let moved=0;
  for(let i=0;i<6000;i++){d.update(.05);moved+=d.v*.05;assert.ok(Number.isFinite(d.car.position.x+d.car.position.z)&&d.s>=0)}
  assert.ok(moved>1000);assert.equal(d.car.userData.wheels.length,4);assert.ok(d.car.userData.wheels[0].rotation.x<0);d.dispose();
 });
}
test('one way chains leading outside the map are removed',()=>{
 const g=buildGraph([{pts:[0,0,5,0]},{oneway:true,pts:[5,0,10,0,15,0]}]);
 assert.equal(g.get('10,0').out.length,1);
});
test('both pine distances have multiple separated crown clusters with evergreen shading',()=>{
 const {pine,pineLo}=_makeHouseGeos();
 for(const g of [pine,pineLo]){
  g.computeBoundingBox();assert.ok(g.boundingBox.min.y>1&&g.boundingBox.min.y<2.4);
  assert.ok(g.attributes.aEver.array.every(x=>x===1));
  assert.ok(g.attributes.position.count>=72);
 }
 assert.ok(pineLo.attributes.position.count<pine.attributes.position.count);
});
