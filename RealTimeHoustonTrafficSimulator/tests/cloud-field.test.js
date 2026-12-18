import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudWind,cloudField} from '../src/core/cloud-field.js';
test('Houston wind moves clouds downwind and handles calm weather',()=>{
  for(const [deg,x,z] of [[0,0,1],[90,-1,0],[180,0,-1],[270,1,0]]){
    const [u,v]=cloudWind(deg,10);
    assert.ok(Math.hypot(u-x*4.4704,v-z*4.4704)<1e-6);
  }
  assert.equal(Math.hypot(...cloudWind(33,0)),0);
});
test('cloud density varies by seed with soft borders and solid centres',()=>{
  const a=cloudField(73);
  assert.deepEqual(a,cloudField(73));assert.notDeepEqual(a,cloudField(997));
  for(const seed of [73,127,403,997]){
    const p=cloudField(seed);
    assert.ok(p[4*(64*128+64)+3]>185);
    for(let i=0;i<128;i++)for(const k of [i,127*128+i,i*128,127+i*128])assert.ok(p[k*4+3]<2);
  }
});
