import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mapping} from '../src/render/houston-photo.js';
import {makeGeo} from '../src/core/geo.js';
import {localSearch} from '../src/route/local-search.js';
const geo=makeGeo({lat:29.7604,lng:-95.3698,unitsPerMile:1609.344});
const data=path=>JSON.parse(readFileSync('public/data/houston/'+path+'.json'));
test('Downtown lies in three complete aerial mosaics',()=>{
 const layers=data('aerial/index');
 assert.equal(layers.length,3);
 for(const tile of layers){
   assert.equal(tile.count,tile.w**2);
   const [u,v,c,d,e]=mapping(tile,geo.worldToGeo);
   assert.ok(u>.4&&u<.6&&v>.4&&v<.6&&c>0&&d>0);
   const z=18000,lat=geo.worldToGeo(0,z).lat*Math.PI/180;
   const exact=((1-Math.asinh(Math.tan(lat))/Math.PI)*2**(tile.z-1)-tile.y)/tile.w;
   assert.ok(Math.abs(exact-v-d*z-e*z*z)*tile.w*256<.1);
 }
});
test('Local search distinguishes street points from numbered addresses',async t=>{
 t.mock.method(globalThis,'fetch',async path=>({json:async()=>path.includes('streets')?[['Smith Street',3,4]]:{p:[]}}));
 const search=localSearch(geo.geoToWorld);
 await new Promise(r=>setTimeout(r,20));
 assert.equal(search('smith st')[0].street,true);
 assert.deepEqual(search('1600 Smith St'),[]);
 assert.match(search('IAH')[0].n,/Bush/);
});
