import test from 'node:test';
import assert from 'node:assert/strict';
import {homeDistrict} from '../src/render/blocks.js';
import {palmCrown} from '../src/render/royal-palm.js';
import {cloudImmersion} from '../src/core/flight-clouds.js';
test('Palm Royale targets mansion lots and excludes sheds and large facilities',()=>{
 assert.equal(homeDistrict(-23483,21294,22,23.9,5.6),'royale');
 assert.equal(homeDistrict(-23483,21294,6,4,3),null);
 assert.equal(homeDistrict(-23483,21294,88,65,12),null);
 const g=palmCrown();g.computeBoundingSphere();assert.ok(g.boundingSphere.radius<5);g.dispose();
});
test('high cloud entry at 37000 feet is local and smooth',()=>{
 const y=37000*.3048-11000;
 const sample=x=>cloudImmersion(x,y,0,6000,'ci');
 assert.ok(sample(0)>.95&&sample(0)>sample(1750));
 assert.equal(sample(3100),0);
 assert.equal(cloudImmersion(0,11000,0,6000,'ci'),0);
});
