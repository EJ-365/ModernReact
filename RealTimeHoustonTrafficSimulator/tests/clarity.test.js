import test from 'node:test';
import assert from 'node:assert/strict';
import {displayRatio} from '../src/render/clarity.js';
test('fixed 4K supersamples Full HD while native preserves desktop pixels',()=>{
 assert.equal(displayRatio('uhd',1920,1080,1,8192),2);
 assert.equal(displayRatio('native',1920,1080,1,8192),1);
 assert.equal(displayRatio('sharp',1920,1080,1,8192),1.5);
 assert.equal(displayRatio('uhd',1920,1080,1,2048)*1920,2048);
 assert.ok(displayRatio('uhd',2000,2000,2,8192)**2*4000000<=8294401);
});
