import test from 'node:test';
import assert from 'node:assert/strict';
import {flightMatches} from '../src/flight-search.js';
import {bicycle} from '../src/cycle.js';
import {Group,Box3} from 'three';
const flights=[{cs:'UAL0123'},{cs:'SWA123',csIata:'WN123'},{cs:'AAL1234'},{cs:'FFT009'},{cs:'UAL123A'}];
const find=q=>flightMatches(q,flights,{UAL:'UA',SWA:'WN',FFT:'F9'});
test('exact flight IDs, spaces, padding and airline aliases',()=>{
 for(const id of ['ua 123','UAL-0123','UA123'])assert.deepEqual(find(id),[flights[0]]);
 assert.deepEqual(find('F99'),[flights[3]]);
 assert.deepEqual(find('WN123'),[flights[1]]);
 assert.deepEqual(find('123'),flights.slice(0,2));
 for(const q of ['','UA12','ZZ123'])assert.deepEqual(find(q),[]);
});
test('bike variants fit the ground and respect saved accessories',()=>{
 for(const bikeStyle of ['city','road','trail']){
 const person={root:new Group(),head:new Group(),hairGroup:new Group()};
 bicycle(person,{bikeStyle,rack:true,rim:'#acbfed'});
 assert.equal(person.rack.visible,true);
 assert.equal(person.rim.color.getHexString(),'acbfed');
 assert.ok(Math.abs(new Box3().setFromObject(person.root).min.y)<.001);
 }
});

import {setupFlightSearch} from '../src/flight-search.js';
test('track selects only a current exact flight and reports coverage misses',()=>{
 const input={value:'UA 123',addEventListener(){},blur(){}},output={},div={replaceChildren(){}};
 let submit,selected,available=flights;
 setupFlightSearch({querySelector:k=>({input,output,div})[k],addEventListener:(k,fn)=>submit=()=>fn({preventDefault(){}})},()=>available,{UAL:'UA'},f=>{selected=f;return true});
 submit();assert.equal(selected,flights[0]);
 selected=null;input.value='AA999';submit();assert.equal(selected,null);assert.match(output.textContent,/No match/);
 available=[];submit();assert.match(output.textContent,/Waiting/);
});
