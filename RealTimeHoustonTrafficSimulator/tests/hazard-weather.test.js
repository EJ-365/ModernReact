import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rainOutlook,alertSummary,drift,channelIndex,exposure} from '../src/core/hazard-weather.js';
test('rolling rain windows ignore old rain and reject incomplete totals',()=>{
 const h={precipitation:Array(30).fill(1)};
 h.precipitation[4]=18;h.precipitation[5]=3;
 assert.deepEqual(rainOutlook(h,4,.5),[2,7,25]);
 h.precipitation[10]=null;
 assert.deepEqual(rainOutlook(h,4,.5),[2,null,null]);
 assert.deepEqual(rainOutlook(h,29),[null,null,null]);
});
test('missing and stale alerts differ from empty, cancelled and expired',()=>{
 const now=Date.now(),f={properties:{status:'Actual',event:'Flood Warning',expires:new Date(now+400000).toISOString()}};
 const feed={ok:true,at:now,features:[f]};
 assert.deepEqual(alertSummary(feed,now),[f]);
 assert.equal(alertSummary(feed,now+300001),null);
 assert.equal(alertSummary({...feed,ok:false},now),null);
 assert.deepEqual(alertSummary({...feed,at:now+400000},now+400000),[]);
 f.properties.messageType='Cancel';assert.deepEqual(alertSummary(feed,now),[]);
});
test('Houston buffers follow all six mapped channels',()=>{
 const {rows}=JSON.parse(readFileSync(new URL('../src/core/houston-channels.json',import.meta.url)));
 assert.equal(new Set(rows.map(r=>r[0])).size,6);
 const weight=channelIndex(rows,140);
 for(const [,pts] of rows)assert.equal(weight(...pts[0]),1);
 assert.equal(weight(110000,110000),0);
 const line=channelIndex([['test',[[-550,10],[510,10]]]],100);
 assert.equal(line(-505,60),.5);assert.equal(line(30,111),0);
});
test('wind moves downwind, overlapping zones stay bounded',()=>{
 assert.ok(drift(10,0)[1]>0);assert.ok(drift(10,90)[0]<0);
 assert.deepEqual(drift(null,40),[0,0]);
 assert.equal(exposure(Array(2).fill({x:0,z:0,r:4}),0,0),1);
});
