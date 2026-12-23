import test from 'node:test';
import assert from 'node:assert/strict';
import {liveAirFeed} from '../src/feeds/live-air.js';

const plane={hex:'a5cf3c',flight:'UAL1907 ',lat:29.76,lon:-95.37,seen_pos:1};

function json(body,status=200){
  return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
}

test('browser feed uses same-origin ADS-B proxies when Pages is missing',async()=>{
  const calls=[];
  const original=globalThis.fetch;
  globalThis.fetch=async url=>{
    calls.push(String(url));
    if(String(url)==='/api/flight/_houston')return new Response(null,{status:404});
    if(String(url)==='/api/adsblol/v2/lat/29.7604/lon/-95.3698/dist/75'){
      return json({now:Date.now(),ac:[plane]});
    }
    throw Error('unexpected '+url);
  };
  try{
    const feed=await liveAirFeed('_houston');
    assert.equal(feed.source,'ADSB.lol');
    assert.equal(feed.ac[0].hex,'a5cf3c');
    assert.deepEqual(calls,['/api/flight/_houston','/api/adsblol/v2/lat/29.7604/lon/-95.3698/dist/75']);
  }finally{globalThis.fetch=original}
});

test('browser callsign lookup uses the adsb.lol proxy after Pages fails',async()=>{
  const calls=[];
  const original=globalThis.fetch;
  globalThis.fetch=async url=>{
    calls.push(String(url));
    if(String(url)==='/api/flight/UAL1907')return new Response(null,{status:404});
    if(String(url)==='/api/adsblol/v2/callsign/UAL1907'){
      return json({now:Date.now(),ac:[plane]});
    }
    throw Error('unexpected '+url);
  };
  try{
    const feed=await liveAirFeed('UAL1907');
    assert.equal(feed.ac[0].flight,'UAL1907 ');
    assert.equal(calls[1],'/api/adsblol/v2/callsign/UAL1907');
  }finally{globalThis.fetch=original}
});

test('edge feed still queries providers directly',async()=>{
  const calls=[];
  const original=globalThis.fetch;
  globalThis.fetch=async url=>{
    calls.push(String(url));
    if(String(url)==='https://api.adsb.lol/v2/lat/29.7604/lon/-95.3698/dist/75'){
      return json({now:Date.now(),ac:[plane]});
    }
    throw Error('unexpected '+url);
  };
  try{
    const feed=await liveAirFeed('_houston',undefined,true);
    assert.equal(feed.source,'ADSB.lol');
    assert.deepEqual(calls,['https://api.adsb.lol/v2/lat/29.7604/lon/-95.3698/dist/75']);
  }finally{globalThis.fetch=original}
});
