import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {createSky} from '../src/render/sky.js';

test('sky covers all corners without depth or world clipping',()=>{
  const sky=createSky({});
  assert.equal(sky.frustumCulled,false);
  assert.equal(sky.material.depthWrite,false);
  assert.equal(sky.material.depthTest,false);
  assert.deepEqual([...sky.geometry.attributes.position.array],[-1,-1,0,3,-1,0,-1,3,0]);
  assert.match(sky.material.fragmentShader,/mix\(haze,c,smoothstep\(0.0,0.2,d.y\)\)/);
});

test('sky rays match camera rays across adjacent photo tiles',()=>{
  const c=new PerspectiveCamera(63,2,.1,300000);
  c.position.set(92000,11500,-23000);
  c.rotation.set(.3,1,.2);
  c.updateMatrixWorld();
  for(const left of [0,1000]){
    c.setViewOffset(2000,1000,left,0,1000,1000);
    const m=c.projectionMatrix.elements;
    for(const x of [-1,0,1]){
      const ray=new Vector3((x+m[8])/m[0],(.25+m[9])/m[5],-1).transformDirection(c.matrixWorld);
      const expected=new Vector3(x,.25,0).unproject(c).sub(c.position).normalize();
      assert.ok(ray.distanceTo(expected)<1e-8);
    }
  }
});
