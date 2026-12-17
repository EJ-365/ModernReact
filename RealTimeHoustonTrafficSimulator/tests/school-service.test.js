import test from 'node:test';
import assert from 'node:assert/strict';
import {schoolDay,eligibleRoad} from '../src/render/school-service.js';
import {makeTrafficHeavy} from '../src/render/traffic-heavy.js';
test('school buses use Houston dates independent of hour and daylight saving',()=>{
 for(const iso of ['2026-08-10T05:00Z','2026-12-16T06:00Z','2026-12-19T05:59Z','2027-01-05T06:00Z','2027-05-28T22:00Z'])assert.equal(schoolDay(new Date(iso)),true,iso);
 for(const date of ['2026-11-06','2026-11-25','2026-12-19','2026-12-21','2027-01-04','2027-03-09','2027-04-16'])assert.equal(schoolDay(new Date(date+'T18:00Z')),false,date);
 assert.equal(schoolDay(new Date('2027-07-12T18:00Z')),null);
 assert.ok(eligibleRoad('residential')&&!eligibleRoad('motorway'));
});
test('school and METRO models have separate body shapes and working lamp slots',()=>{
 const model=makeTrafficHeavy('school'),metro=makeTrafficHeavy('bus');
 assert.ok(model.userData.lampHead&&model.userData.lampTail);
 assert.notEqual(model.children[0].geometry,metro.children[0].geometry);
 for(const m of model.children)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
});
