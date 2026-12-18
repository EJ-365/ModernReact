import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tourStep,wallSeconds,arrivalSeconds} from '../src/core/tour-clock.js';
import {matchesAddress} from '../src/route/address-match.js';
import {roofTile} from '../src/render/roof-overview.js';
test('a 5 FPS drive or flight preserves real elapsed seconds',()=>{
 for(const rate of [1,2,4,10]){
   const {steps,seconds}=tourStep(.2,rate);
   assert.ok(seconds/steps<=.06);
   assert.equal(5*seconds,rate);
   assert.equal(wallSeconds(2640,rate),2640/rate);
 }
});
test('flight estimate accounts for accelerating and descending',()=>{
 const q={remaining:1100000,altitude:11277.6,speed:247,phase:'cruise',jet:true,fast:false,level:37000};
 const normal=arrivalSeconds(q),fast=arrivalSeconds({...q,fast:true});
 assert.ok(normal>q.remaining/247&&fast<normal&&fast>q.remaining/592);
 assert.ok(arrivalSeconds({...q,phase:'roll',altitude:0,speed:0})>normal);
});
test('reject changes to street name and house number while allowing abbreviations',()=>{
 const r={n:'125 N Main St, Sugar Land, TX 77479'};
 for(const q of ['125 S Main St','125 Main St','125 N Main Ave','125 N Main St, Houston','124 N Main St'])assert.equal(matchesAddress(q,r),false,q);
 assert.ok(matchesAddress('125 North Main Street, Sugar Land TX 77479',r));
});
test('all packaged footprints are accessible and overview yields to detailed homes',()=>{
 const path='public/data/houston/blocks/';
 const index=JSON.parse(readFileSync(path+'index.json'));
 let count=0;
 for(const key of index.files){
  const bytes=readFileSync(path+key);
  assert.equal(bytes.length%16,0);count+=bytes.length/16;
 }
 assert.equal(count,index.total);
 const tile=roofTile(new Uint16Array([100,100,250,125,0,38,0,0]),0,0);
 const width=()=>tile.geometry.attributes.roofBox.getZ(0);
 assert.ok(width()>0);
 tile.userData.refresh(new Map([['0_0',true]]));assert.equal(width(),0);
 tile.userData.refresh(new Map());assert.ok(width()>0);
});
