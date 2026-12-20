import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {planFreewaySigns} from '../src/render/houston-signs.js';
import {pavement,corner} from '../src/render/sign-clearance.js';
import {gatePoses,aircraftHeight,wallPoint} from '../src/render/gates.js';
import {stalledQueue} from '../src/render/obstructions.js';
test('I-45 approaching NASA Bypass has advance and exit boards with clear supports',()=>{
 const {roads}=JSON.parse(fs.readFileSync('public/data/houston/roads-major.json'));
 const hit=pavement(roads);
 const list=planFreewaySigns(roads).exits.filter(s=>s.text.includes('Space Center Houston'));
 assert.ok(list.some(s=>s.advance)&&list.some(s=>!s.advance));
 for(const s of list)assert.ok(!hit(s.x-s.uz*(s.w/2+2.8),s.z+s.ux*(s.w/2+2.8)));
});
test('street blade clears the full width of a skewed arterial and skips blocked corners',()=>{
 const hit=pavement([{p:[0,0,0,100],w:7},{p:[-50,-20,50,20],w:22}]);
 const u={x:0,z:0,ux:0,uz:20,r:{w:7}};
 const b=corner(u,22,hit);
 assert.ok(b&&!hit(b.x,b.z)&&b.z>11);
 assert.equal(corner(u,22,()=>true),null);
});
test('freeway queue sees a distant stopped leader and respects downstream traffic',()=>{
 const c={h:'motorway',L:145},lane=Array.from({length:18},(_,i)=>({c,li:0,u:i*8,v:0,len:5,stopTime:15}));
 assert.equal(stalledQueue(lane,0),lane.at(-1));
 lane.at(-1).nx={lanes:[[{u:5,v:0}]]};
 assert.equal(stalledQueue(lane,0),null);
});
test('gate pose uses the terminal wall, deduplicates stands, clears other aircraft',()=>{
 const d=JSON.parse(fs.readFileSync('public/data/houston/airports.json'));
 const gates=gatePoses(d);assert.ok(gates.length>60);
 for(const [i,g] of gates.entries()){
   assert.ok(g.room>=20&&Number.isFinite(g.hd));
   assert.ok(gates.slice(i+1).every(o=>Math.hypot(o.x-g.x,o.z-g.z)>=40));
 }
 assert.equal(wallPoint([0,0,100,0,100,5,0,5],50,-10).d,10);
 assert.equal(aircraftHeight({userData:{gearDrop:5.25}},.87),.215+5.25*.87);
});
