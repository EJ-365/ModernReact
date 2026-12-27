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

import {BoxGeometry,InstancedMesh,Matrix4,MeshBasicMaterial,Scene} from 'three';
import {createInstanceCuller} from '../src/render/instance-cull.js';
test('adaptive detail preserves nearby objects and restores distant ones',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(55,1,.15,50000);
 const boxes=new InstancedMesh(new BoxGeometry(8,8,8),new MeshBasicMaterial(),160);
 for(let i=0;i<160;i++)boxes.setMatrixAt(i,new Matrix4().makeTranslation(0,0,-10*(1+i)));
 scene.add(boxes);
 const culler=createInstanceCuller({scene,camera,scanEveryMs:0,settleMs:0,budgetMs:100});
 culler.update(5000);culler.update(5000,true);
 assert.ok(boxes.count>0&&boxes.count<160);
 culler.update(5000,false);assert.equal(boxes.count,160);
});
