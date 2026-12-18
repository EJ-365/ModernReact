import test from 'node:test';
import assert from 'node:assert/strict';
import {routeLevel,ceilingFt} from '../src/core/flight-level.js';
test('long cruise and short routes',()=>{
 assert.equal(routeLevel(6000,'b787'),43000);
 assert.equal(routeLevel(6000,'b737'),41000);
 assert.equal(routeLevel(6000,'b737',false),40000);
 assert.ok(routeLevel(200,'b737')<20000);
});
test('airframe limits',()=>{
 for(const m of ['b787','b737','a320','prop','heli','fighter','c130','b2'])
 for(const e of [true,false])for(const km of [120,500,1200,7000])
 assert.ok(routeLevel(km,m,e)<=ceilingFt(m));
});
