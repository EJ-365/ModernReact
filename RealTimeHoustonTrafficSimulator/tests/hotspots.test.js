import test from 'node:test';
import assert from 'node:assert/strict';
import {overview,selectHotspots} from '../src/hotspots.js';
test('neighborhoods and low tilted cameras never show markers',()=>{
 assert.equal(overview(1,9700,400,1),false);
 assert.equal(overview(.5,9000,9000,1),false);
 assert.equal(overview(1,500,450,1),false);
 assert.equal(overview(1,9300,7000,1),true);
});
test('only separated heavy traffic appears, capped by display width',()=>{
 const rows=[0,60,62,155,256,350,450].map(x=>({hs:{x,y:120},cong:x===155?.35:.85}));
 const visible=w=>selectHotspots(rows,p=>p,w,400).map(p=>p.x);
 assert.deepEqual(visible(1100),[60,256,350]);
 assert.deepEqual(visible(380),[60,256]);
});
import {createHotspotLayer} from '../src/hotspots.js';
import {PerspectiveCamera} from 'three';
test('toggle preserves stats and clears markers immediately in close, photo and tour views',t=>{
 let layer,click,blocked=false,conditions=0;
 const dots=[];
 const toggle={setAttribute(){},addEventListener(k,f){click=f}};
 globalThis.document={getElementById:()=>toggle,createElement:()=>({style:{},append(el){dots.push(el)},setAttribute(){}}),body:{append(el){layer=el},matches:()=>blocked}};
 globalThis.innerWidth=1000;globalThis.innerHeight=700;
 t.after(()=>{delete globalThis.document;delete globalThis.innerWidth;delete globalThis.innerHeight});
 const camera=new PerspectiveCamera(50,1,.1,50000);
 camera.position.set(0,4000,2000);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const ui=createHotspotLayer([{x:0,z:0,name:'test'}],()=>{conditions++;return {cong:.9,live:true}});
 assert.equal(ui.sample(1).cong,.9);
 ui.draw(1,camera,true);assert.ok(layer.hidden);
 click();ui.draw(2,camera,true);assert.ok(!layer.hidden&&!dots[0].hidden);
 ui.draw(3,camera,false);assert.ok(layer.hidden);
 ui.draw(4,camera,true);blocked=true;ui.draw(5,camera,true);assert.ok(layer.hidden);
 blocked=false;ui.draw(6,camera,true);click();assert.ok(layer.hidden);
 ui.sample(2100);assert.equal(conditions,2);
});
