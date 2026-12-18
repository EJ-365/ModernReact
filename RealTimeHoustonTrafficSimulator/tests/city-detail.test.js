import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {distribution} from '../src/render/distribution.js';
import {makeTourCar} from '../src/tour.js';
test('stream, connect and release poles, skip pavement and bridges',()=>{
 const scene=new T.Scene();let push;
 const update=distribution(scene,{net:[],onTile:f=>push=f},x=>x<2015);
 const way={r:{id:1,w:8,h:'primary'},f:{n:2,cum:[0,200],pts:[2000,0,2200,0],nx:[0,0],nz:[1,1]}};
 push('add','a',[way,{...way,r:{...way.r,b:1}}]);const eye={x:2100,y:8,z:0};
 update(eye);assert.deepEqual(scene.children.map(m=>m.count),[4,3]);
 const m=new T.Matrix4();scene.children[1].getMatrixAt(0,m);
 assert.ok(Math.abs(new T.Vector3(0,0,1).applyMatrix4(m).x-2099)<.01);
 push('remove','a');update(eye);assert.equal(scene.children[0].count,0);
});
test('all passenger vehicle meshes have finite bounds and fit lanes',()=>{
 for(const style of ['sedan','suv','pickup','coupe','van','ev','hatch','muscle','cyber','sport','super']){
 const car=makeTourCar(0xffffff,style,false);
 const dim=new T.Box3().setFromObject(car).getSize(new T.Vector3());
 assert.ok(dim.x>1.5&&dim.x*1.08<3&&dim.y>1&&dim.z>3,style);
 }
});
