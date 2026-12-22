import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src=readFileSync(new URL('../src/app-main.js',import.meta.url),'utf8');
test('metro outlook and fresh alerts never enable map overlays on their own',()=>{
  const st={alerts:{tornado:[],hurricane:[]},showTornado:false,showHurricane:false};
  const sync=runInNewContext(src.slice(src.indexOf('function stormHasLocalTornado'),src.indexOf('function stormTrackerOrigin'))+';syncStormLayerAvailability',{window:{STORM_TRACKER:st},$:()=>null});
  sync();
  st.metroRisk={};st.alerts.hurricane.push({});sync();
  assert.equal(st.showTornado,false);assert.equal(st.showHurricane,false);
  st.showTornado=true;sync();assert.equal(st.showTornado,true);
  st.metroRisk=null;sync();assert.equal(st.showTornado,false);
  st.alerts.tornado.push({});sync();assert.equal(st.showTornado,false);
});
test('weather polygons cannot fill the scene and alert clicks cannot enable layers',()=>{
  const weather=src.slice(src.indexOf('function stormHasLocalTornado'),src.indexOf('function houSunTimes',src.indexOf('function stormHasLocalTornado')));
  assert.match(weather,/stormMakeLine/);
  assert.doesNotMatch(weather,/stormMakePolyMesh|show(Tornado|Hurricane)\s*=\s*true/);
});
