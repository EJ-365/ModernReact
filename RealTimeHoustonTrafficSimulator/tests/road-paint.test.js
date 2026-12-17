import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {roadPaint} from '../src/render/road-paint.js';
import {createHoustonSignals} from '../src/render/houston-signals.js';

test('neighborhood streets and collectors have distinct markings',()=>{
 assert.deepEqual(roadPaint({h:'residential',w:7.2,l:2,n:'Rose Court'}),[3.6,-1,0]);
 assert.deepEqual(roadPaint({h:'residential',w:7.2,l:2,n:'Pheasant Creek Drive'}),[3.6,-1,1]);
 assert.deepEqual(roadPaint({h:'secondary',w:15,l:4,o:'no'}),[7.5,-2,2]);
});
test('divided highways and ramps keep directional edges and lane counts',()=>{
 assert.deepEqual(roadPaint({h:'motorway',w:16,l:4,o:1}),[8,4,3]);
 assert.deepEqual(roadPaint({h:'motorway_link',w:4,l:1,o:1}),[2,1,4]);
 assert.deepEqual(roadPaint({h:'primary',w:8,o:1}),[4,2,2]);
});
test('signals draw a crossing and approach bar, stop signs only a bar',()=>{
 const parent=new Scene();
 const traffic={signalsNear(x,z,r,cb,includeStops){
   cb(4,.3,0,-1,0,0,-1,'g',3.6,{},false);
   if(includeStops)cb(4,.3,30,-1,0,0,-1,'stop',3.6,{},false);
 }};
 const sg=createHoustonSignals({parent,traffic,max:5});
 sg.update(0,0,150);
 assert.equal(sg.stats.heads,1);
 assert.deepEqual(sg.root.children.slice(-2).map(o=>o.count),[2,6]);
 sg.update(0,0,1500);
 assert.deepEqual(sg.root.children.slice(-2).map(o=>o.count),[0,0]);
});
