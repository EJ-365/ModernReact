import test from 'node:test';
import assert from 'node:assert/strict';
import {navigation,roadTitle} from '../src/route/tour-gps.js';
const path=[{x:0,z:0,s:0,name:'I-10 Frontage Road',ref:'I-10',ff:35},{x:0,z:-50,s:50,h:'motorway_link',ref:'I-10',ff:30},{x:60,z:-50,s:110,name:'Katy Freeway',ref:'I-10'}];
test('frontage, ramp and mainline remain distinct at a junction',()=>{
 const n=navigation(path,1,0,path[0],Math.PI,10);
 assert.equal(n.title,'I-10 Frontage Road');
 assert.match(n.next,/Ramp/);
 assert.match(n.line,/L50.0 43.0 L80.0 43.0/);
 assert.equal(navigation(path,0,50,path[1],Math.PI,10).title,'Ramp · I-10');
 assert.equal(navigation(path,0,110,path[2],Math.PI,10).title,'I-10 · Katy Freeway');
 assert.equal(roadTitle({}),'Unnamed road');
});
test('crossing roads at identical coordinates use actual tour progress',()=>{
 const loop=[...path,{...path[0],s:200,name:'Upper deck',ref:''}];
 assert.equal(navigation(loop,0,200,loop[0],0,10).title,'Upper deck');
});
