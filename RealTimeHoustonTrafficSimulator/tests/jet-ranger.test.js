import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {jetRanger} from '../src/jet-ranger.js';

test('JetRanger preserves tour animation, rotor clearance and a small draw budget',()=>{
 const g=jetRanger(0xffffff,0x01615e,()=>[]);
 const {rotor,prop,rotorBlur,gearDrop}=g.userData;
 let meshes=0;
 g.traverse(o=>{
   if(!o.isMesh)return;
   meshes++;
   for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
 });
 assert.ok(meshes<=7);
 const span=new Box3().setFromObject(rotor).getSize(new Vector3());
 assert.ok(Math.abs(span.z-10.15)<.001);
 assert.ok(prop.position.distanceTo(rotor.position)>span.z/2+.75);
 assert.equal(rotorBlur.disc.parent,rotor);
 assert.ok(Math.abs(new Box3().setFromObject(g).min.y+gearDrop)<.01);
 assert.ok(g.getObjectByName('glass').material.transparent===false);
});
