import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trafficSummary} from '../src/hotspots.js';
test('current panel replaces outdated hotspot text',()=>{
  assert.equal(trafficSummary({hot:'I-10 · heavy'}),'I-10 · heavy');
  assert.equal(trafficSummary({hot:null,congPct:0}),'No heavy traffic reported');
  assert.equal(trafficSummary({congPct:null}),'Waiting for traffic data');
});
test('no map layer or saved toggle can restore hotspots',()=>{
  for(const file of ['app.html','src/app-main.js','src/hotspots.js','src/walk.css'])
    assert.doesNotMatch(readFileSync(new URL('../'+file,import.meta.url),'utf8'),/hotspotToggle|mapHotspots|createHotspotLayer|trafficMarkers/);
});
import {modeledSlowdown,reportedSlowdown} from '../src/hotspots.js';
test('road heading, nearby area and simulated speed',()=>{
  const road={name:'Katy Freeway',fx:1,fz:0,mph:19.6,ratio:.3};
  assert.equal(modeledSlowdown({road},()=> 'Spring Branch'),'Katy Freeway E near Spring Branch\nSimulated · Jammed · 20 mph');
  assert.equal(modeledSlowdown({ratio:1},()=>''),null);
  assert.match(modeledSlowdown({ratio:.4},()=> 'Downtown'),/Road unavailable near Downtown/);
});
test('reported segment takes priority over generic facility',()=>{
  const hit={segment:'I-10 westbound from A to B',name:'I-10',cur:26,cong:.56};
  assert.equal(reportedSlowdown(hit,'TranStar',true),hit.segment+'\nTranStar · metro · Heavy · 26 mph');
  assert.equal(reportedSlowdown({...hit,cong:.1},'TranStar'),null);
});
