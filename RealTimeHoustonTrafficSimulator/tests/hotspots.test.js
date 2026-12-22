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
