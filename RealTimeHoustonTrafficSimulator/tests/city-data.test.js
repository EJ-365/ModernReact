import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadCityData} from '../src/world/city-data.js';
test('all catalog maps load with the packaged URL on first request',async()=>{
 const catalog=JSON.parse(await readFile('src/world/catalog.json'));
 for(const {id} of catalog.cities){
  let count=0;
  await loadCityData(id,async url=>{
   count++;
   assert.equal(url.split('?')[0],'/data/world/'+id+'.json');
   return new Response(await readFile('public'+url.split('?')[0]));
  });
  assert.equal(count,1);
 }
});
test('simultaneous reads share a request and recover from stale or invalid responses',async()=>{
 for(const bad of [new Response('',{status:404}),new Response('<html>'),Response.json({id:'wrong',roads:[1]})]){
  const calls=[];
  const request=async(_,opts)=>{calls.push(opts.cache);return calls.length===1?bad:Response.json({id:'dallas',roads:[1]})};
  const a=loadCityData('dallas',request);
  assert.equal(a,loadCityData('dallas',request));
  assert.equal((await a).id,'dallas');
  assert.deepEqual(calls,['force-cache','reload']);
 }
});
