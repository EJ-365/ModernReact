import test from 'node:test';
import assert from 'node:assert/strict';
import {legPlan,flyoverSeconds,rotorSeconds,milestone} from '../src/core/local-flight.js';
import {aircraftArrival,activeSeconds,milesBetween} from '../src/core/arrival.js';
import {wallSeconds} from '../src/core/tour-clock.js';

const s={kind:'plane',mode:'tour',phase:'cruise',planeStyle:'fighter',localHome:{code:'IAH'},p:{x:0,y:400,z:0},v:110,hd:0,orbitR:900};
const target={x:0,z:20000,n:'Downtown'};
test('divert in place and retain first departure across parked legs',()=>{
 const next=legPlan(s,target,'HOU');
 assert.equal(next.landApt,'HOU');
 assert.equal(next.remain,20000);
 assert.equal(next.p,undefined);
 assert.equal(next.v,undefined);
 assert.equal(legPlan({...s,mode:'free'},target,'HOU').mode,'tour');
 const parked={...s,phase:'parked',rw:{code:'SGR'}};
 const leg=legPlan(parked,target,'HOU');
 assert.equal(leg.dep,'SGR');assert.equal(leg.arr,'HOU');assert.equal(leg.home.code,'IAH');
 for(const phase of ['taxi','roll','rollout'])assert.equal(legPlan({...s,phase},target,'IAH'),null);
 assert.equal(legPlan({...s,wx:{}},target,'IAH'),null);
});
test('ETA follows turns, speed and helicopter descent',()=>{
 const state={...s,dest:target};
 const direct=flyoverSeconds(state,true);
 assert.ok(direct>150&&direct<200);
 assert.ok(flyoverSeconds({...state,hd:Math.PI},true)>direct);
 assert.equal(wallSeconds(direct,4),direct/4);
 const heli={...s,planeStyle:'heli',dest:target,phase:'heliDown',p:{...s.p,y:40}};
 assert.equal(milestone(heli),'Landing');
 assert.ok(rotorSeconds(heli)>10);
 assert.equal(rotorSeconds({...heli,holdFloor:40}),null);
});
test('cycling accounts for acceleration, walking uses selected pace',()=>{
 assert.equal(activeSeconds(120,1.5,0,false),80);
 assert.ok(activeSeconds(120,6,0,true)>20);
 assert.equal(activeSeconds(120,6,6,true),20);
 assert.ok(activeSeconds(1,6,0,true)<1.2);
});
test('expired schedule alone never signals landing or invents an ETA',()=>{
 const row={now:123000,expected:122000};
 assert.equal(aircraftArrival(row).time,null);
 assert.equal(aircraftArrival({...row,actual:121000}).landed,true);
 assert.equal(aircraftArrival({...row,expected:130000,scheduled:true}).label,'Scheduled');
 assert.equal(aircraftArrival({...row,distance:115.078,knots:100}).time,row.now+3600000);
 assert.ok(Math.abs(milesBetween(0,179,{lat:0,lng:-179})-138)<1);
});
