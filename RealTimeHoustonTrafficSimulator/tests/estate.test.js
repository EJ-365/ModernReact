import test from 'node:test';
import assert from 'node:assert/strict';
import {homeDistrict,yardDepth} from '../src/render/blocks.js';
test('districts only customize residential scale lots',()=>{
 const river=[-5650,1100];
 assert.equal(homeDistrict(...river,18,16,7),'river');
 assert.equal(homeDistrict(...river,5,4,3),null);
 assert.equal(homeDistrict(...river,25,25,32),null);
 assert.equal(homeDistrict(60,60,19,15,5),null);
 assert.equal(homeDistrict(-13500,-450,18,16,6),'memorial');
});
test('River Oaks deep lots, unlinked parcels and commercial sites',()=>{
 assert.equal(homeDistrict(-5600,1150,33,28,7),'river');
 assert.equal(homeDistrict(-5600,1150,39,39,8),null);
 assert.equal(yardDepth(41,24,.5,.5),29);
 assert.equal(yardDepth(45,16,0,0),0);
 assert.equal(yardDepth(8,16,1,1),0);
});
