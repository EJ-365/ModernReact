import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fitCruiseModel} from '../src/render/air-distance.js';
test('aircraft retains its livery, outline and hidden parts when zoom changes',()=>{
 const plane=new THREE.Group(),mat=new THREE.MeshLambertMaterial({color:0x1369bf});
 const wing=new THREE.Mesh(new THREE.BoxGeometry(35,1,4),mat);
 wing.position.z=3;
 const gear=wing.clone();gear.visible=false;
 plane.add(wing,gear);fitCruiseModel(plane);
 const cruise=plane.children.at(-1);
 plane.userData.setDistance(true);
 assert.equal(wing.visible,false);
 assert.equal(cruise.visible,true);
 assert.ok(Math.abs(cruise.geometry.attributes.color.getX(0)-mat.color.r)<1e-6);
 assert.equal(cruise.geometry.attributes.position.count,36);
 plane.userData.setDistance(false);
 assert.ok(wing.visible&&!gear.visible&&!cruise.visible);
});

import {flightLights} from '../src/render/air-distance.js';
test('night cruise lights follow the airframe and clear on close views and daylight',()=>{
 const scene=new THREE.Scene(),plane=new THREE.Group();
 const lights=flightLights(scene,null);
 plane.add(new THREE.Mesh(new THREE.BoxGeometry(8,4,8),new THREE.MeshBasicMaterial()));
 const tip=new THREE.Sprite(new THREE.SpriteMaterial({color:0xff0000}));
 tip.position.x=4;plane.add(tip);plane.position.x=20;
 plane.userData.nav=[[tip.material,'nav']];
 fitCruiseModel(plane);
 plane.userData.setDistance(true);
 lights.add(plane,1);lights.flush();
 assert.equal(lights.cloud.geometry.drawRange.count,1);
 assert.equal(lights.cloud.geometry.attributes.position.getX(0),24);
 lights.add(plane,0);lights.flush();assert.equal(lights.cloud.visible,false);
 plane.userData.setDistance(false);
 lights.add(plane,1);lights.flush();assert.ok(tip.visible&&!lights.cloud.visible);
});
