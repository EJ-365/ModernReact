import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {uptown} from '../src/render/uptown.js';
test('Uptown mapped boulevard and mall share a bounded static mesh',()=>{
 const {roads}=JSON.parse(readFileSync('public/data/houston/tiles/minor/-3_0.json'));
 const mesh=uptown(roads);
 assert.ok(mesh.userData.trees>80);
 assert.ok(mesh.geometry.index.count<80000);
 assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
 assert.ok(mesh.geometry.boundingSphere.radius<1600);
 assert.equal(mesh.children.length,0);
});
