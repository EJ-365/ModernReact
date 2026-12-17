import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {readFileSync} from 'node:fs';
import {createHoustonStadiums} from '../src/render/houston-stadiums.js';
const list=JSON.parse(readFileSync(new URL('../public/data/houston/stadiums.json',import.meta.url)));
const geoToWorld=(a,b)=>({x:(b+95.3698)*96400,z:(29.7604-a)*111045});
test('metro sports geometry, downtown footprints and shared night lights',async()=>{
 const v=createHoustonStadiums({parent:new Group(),geoToWorld,url:'data:application/json,'+encodeURIComponent(JSON.stringify(list))});
 const {stadiums}=await v.ready;
 console.log(stadiums,'venues',v.root.children.map(m=>m.geometry.attributes.position.count/3));
 assert.ok(stadiums>=80);
 assert.equal(v.root.children.length,2);
 for(const mesh of v.root.children)assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
 for(const [lat,lng] of [[29.750874,-95.362156],[29.757253,-95.355354],[29.752041,-95.352207]]){
 const {x,z}=geoToWorld(lat,lng);assert.ok(v.contains(x,z));
 }
 assert.equal(v.contains(0,0),false);
 const m=v.root.children[1].material,day=m.color.r;
 v.setNight(1);assert.ok(m.color.r>day);
});
