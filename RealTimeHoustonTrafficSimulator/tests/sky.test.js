import test from 'node:test'
import assert from 'node:assert/strict'
import {solveHeights} from '../src/render/houston-roads.js'
import {terminalMovement,positionTime} from '../src/feeds/air-time.js'
test('local layers and drainage bridges stay near grade and freeway decks stay raised',()=>{
 const ends=solveHeights(['residential','residential','motorway'].map((h,i)=>({h,p:[i*100,0,i*100,30],b:i>0,y:1}))).ends
 assert.equal(ends[0].d,0);assert.ok(ends[1].d<.5);assert.ok(ends[2].d>5)
})
test('a cross street vertex pins a ramp approach at grade',()=>{
 const {H,ends}=solveHeights([{h:'motorway',b:1,y:1,p:[0,0,50,0]},{h:'primary',p:[50,0,85,0]},{h:'secondary',p:[85,-20,85,0,85,20]}])
 assert.equal(H.get(ends[1].b)||0,0)
})
test('terminal direction and altitude reject conflicting movements',()=>{
 const fields=[{lat:29.9844,lng:-95.3414,code:'IAH'}]
 const move=(alt,vs,hdg)=>terminalMovement(29.8844,-95.3414,alt,vs,hdg,fields)
 assert.equal(move(2000,-850,0).kind,'arrivals')
 assert.equal(move(3200,950,180).kind,'departures')
 assert.equal(move(22000,-850,0),null)
 assert.equal(move(2500,750,0),null)
 assert.equal(move(2500,0,90),null)
})
test('both ADS-B feed clocks retain current positions and reject expired tracks',()=>{
 const now=1797457100501
 for(const stamp of [now,now/1000]){assert.equal(positionTime(stamp,3,now),now-3000);assert.equal(positionTime(stamp,125,now),0)}
})
