import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {moonAt} from '../src/lunar.js';
import {walkDrone} from '../src/walk-camera.js';
import {bikeLight} from '../src/bike-light.js';

test('Houston moonset and moonrise bracket the 26 Dec 2026 local horizon crossings',()=>{
 // Houston CST, reference 09:40 and 20:46, allow 10 min for ephemeris and refraction.
 const at=(h,m)=>moonAt(Date.UTC(2026,11,26,h+6,m));
 assert.ok(at(9,30).y>0 && at(9,50).y<0);
 assert.ok(at(20,36).y<0 && at(20,56).y>0);
 assert.ok(at(20,56).x>0 && at(9,30).x<0);
 assert.ok(at(2,0).fraction>.9);
 assert.ok(Number.isFinite(at(2,0).rotation));
 assert.notEqual(at(2,0).y,moonAt(Date.UTC(2026,11,26,8),51.5,0).y);
});
test('overhead camera looks down without flipping and zoom stays bounded',()=>{
 const drone=walkDrone(()=>false),camera=new PerspectiveCamera(55,1,.15,42000),p=new Vector3();
 for(let i=0;i<180;i++)drone.frame(camera,p,0,1/60,'overhead',true);
 assert.ok(camera.getWorldDirection(new Vector3()).y<-.99);
 assert.ok(camera.position.y>13);
 drone.zoom(1e6);
 for(let i=0;i<360;i++)drone.frame(camera,p,0,1/60,'overhead',true);
 assert.ok(camera.position.length()<camera.far);
});
test('bike lights follow rider, support manual override and clean up',t=>{
 const old=globalThis.document;
 t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document});
 globalThis.document={createElement:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})};
 const scene=new Scene(),lamp=bikeLight(scene),rig=scene.children[0],p=new Vector3(10,1,33);
 lamp.update(p,.7,'auto',0);assert.equal(rig.visible,false);
 lamp.update(p,.7,'auto',1);assert.ok(rig.visible&&rig.position.equals(p));assert.equal(rig.rotation.y,.7);
 lamp.update(p,0,'off',1);assert.equal(rig.visible,false);
 lamp.update(p,0,'on',0);assert.ok(rig.visible);
 lamp.update(p,0,"on",0,8,.1,.04);const reach=rig.children[0].scale.y,tail=rig.children[1].material.opacity;
 lamp.update(p,0,"on",0,3,.1,.04);assert.ok(rig.children[0].scale.y<reach);assert.ok(rig.children[1].material.opacity>tail);
 lamp.dispose();assert.equal(scene.children.length,0);
});

test('I-69 short deck continuation retains grade through the ramp split',async()=>{
 const {solveHeights,profile}=await import('../src/render/houston-roads.js');
 const roads=[[0,0,100,0],[100,0,100.7,0],[100.7,0,180,0],[100.7,0,180,30]].map((p,i)=>({p,h:i===3?'motorway_link':'motorway',b:i===0}));
 const {H,ends}=solveHeights(roads);
 const {ys}=profile(roads[1],ends[1],H);
 assert.notEqual(ends[1].a,ends[1].b);
 assert.ok(ys.at(-1)>5 && Math.abs(ys[0]-ys.at(-1))<.05);
 assert.equal(ys.at(-1),profile(roads[3],ends[3],H).ys[0]);
});
