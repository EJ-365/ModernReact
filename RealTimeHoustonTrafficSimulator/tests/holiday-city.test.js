import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formation,houstonNow,newYearText} from '../src/fx/holiday-lights.js';
import {eventFor,createCelebrations} from '../src/fx/celebrate.js';
import {airportLabel,recordAirport} from '../src/feeds/airport-names.js';
import * as T from 'three';
test('Houston holidays, countdown and midnight rollover',()=>{
 const now=s=>houstonNow(Date.parse(s));
 assert.equal(eventFor(now('2026-12-21T03:00Z')).id,'christmas');
 assert.equal(newYearText(now('2027-01-01T05:59:59Z')),'1');
 assert.equal(newYearText(now('2027-01-01T06:00:00Z')),'2027');
 assert.equal(eventFor(now('2027-01-01T04:01Z')).id,'newyear');
 for(const name of ['newyear','christmas'])assert.ok(formation(name,'2027').flat().every(Number.isFinite));
});
test('municipality is retained and safe for HTML',()=>{
 recordAirport('XYZ',{municipality:'A <test>',name:'Example'});
 assert.equal(airportLabel('XYZ').c,'A test');assert.equal(airportLabel('ORD').c,'Chicago');
});
test('traffic weights preserve volume',()=>{
 const src=readFileSync('src/app-main.js','utf8').split('const VEH_TYPES=[')[1].split('];')[0];
 const t=Object.fromEntries([...src.matchAll(/id:'(\w+)',.*?\bp:([\d.]+)/g)].map(m=>[m[1],+m[2]]));
 assert.ok(Math.abs(Object.values(t).reduce((a,b)=>a+b,0)-1)<1e-6);assert.ok(t.moto+t.scooter<.01);
});
test('holiday particles build and release in both modes',()=>{
 const grad=()=>({addColorStop(){}});
 const ctx={createLinearGradient:grad,createRadialGradient:grad,fillRect(){},measureText(){return {width:600}},fillText(){}};
 Object.assign(globalThis,{addEventListener(){},document:{createElement:()=>({getContext:()=>ctx})},innerHeight:900,devicePixelRatio:1});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const fx=createCelebrations({scene,camera});fx.cfg.sound=false;
 for(const mode of ['christmas','newyear','off']){
 fx.cfg.mode=mode;for(let i=0;i<160;i++)fx.update(.05,1);
 assert.equal(scene.getObjectByName('celebrations').visible,mode!=='off');
 }
});
