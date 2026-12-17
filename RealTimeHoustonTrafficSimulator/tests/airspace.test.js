import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFix,positionTime} from '../src/feeds/air-time.js';
import {makeTrafficHeavy} from '../src/render/traffic-heavy.js';
test('Houston track travels east at constant latitude and stops coasting',()=>{
 const p=t=>projectFix(29.76,-95.37,345,90,t,false);
 assert.equal(p(30)[0],29.76);
 assert.ok(p(60)[1]>p(30)[1]);
 assert.deepEqual(p(65),p(116));
 assert.deepEqual(projectFix(30,-95,15,0,12,true),projectFix(30,-95,15,0,90,true));
});
test('reject old snapshots even with fresh HTTP date',()=>{
 const now=Date.now();
 assert.equal(positionTime(now,121,now),0);
 assert.equal(positionTime(now,2,now),now-2000);
});
test('bus geometry and both stripe materials load',()=>{
 const bus=makeTrafficHeavy('bus');
 const colors=bus.children.map(m=>m.material.color.getHex());
 assert.ok(colors.includes(0x005596)&&colors.includes(0xd52d3c));
 for(const m of bus.children)assert.ok(m.geometry.attributes.position.count>0);
});
