import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {walkDrone} from '../src/walk-camera.js';
test('drone zoom eases, stays in range and bounds terrain probes',()=>{
 let n=0;
 const drone=walkDrone(()=>{n++;return false}),cam=new PerspectiveCamera(55,1,.15,300000),p=new Vector3();
 const step=()=>{n=0;drone.frame(cam,p,0,1/60,'steady',true);assert.ok(n<30);return cam.position.length()};
 drone.zoom(.001);
 for(let i=0;i<450;i++)step();
 assert.ok(step()<2);
 drone.zoom(1e6);
 assert.ok(step()<4);
 for(let i=0;i<500;i++)step();
 assert.ok(step()>20000 && step()<cam.far);
 drone.reset();
 assert.ok(step()<8);
});
