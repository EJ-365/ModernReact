import test from 'node:test'
import assert from 'node:assert/strict'
import {matchesAddress,streetQuery} from '../src/route/address-match.js'
import {motorcycle} from '../src/render/motorcycle.js'
import {buildPath} from '../src/route/houston-route.js'
test('address number, street, city and ZIP must match',()=>{
 assert.equal(streetQuery('1600 Smith Street Houston TX 77002',{st:'Smith St'}),'1600 Smith Street Houston TX 77002')
 assert.ok(!matchesAddress('1600 Smith Dr',{n:'1600 Smith Terrace Dr, Katy'}))
 const r={n:'1600 SMITH ST, HOUSTON, TX, 77002'}
 assert.ok(matchesAddress('1600 Smith Street, Houston, Texas 77002',r))
 for(const q of ['160 Smith St','1600 Smith Dr','1600 Smith St, Katy','1600 Smith St, Houston, TX 77003'])assert.ok(!matchesAddress(q,r))
 assert.ok(matchesAddress('1600 Smi',r,true))
})
test('motorcycle has distinct headlights, brake lamp and rider',()=>{
 const g=motorcycle()
 assert.ok(g.children.length>15&&g.userData.lampHead!==g.userData.lampTail)
})
test('short final lane terminates on the road with finite positions',()=>{
 const c={f:{n:2,pts:[0,0,0,80],nx:[1,1],nz:[0,0],m:[1,1]},nl:1,hw:3.6,laneW:3,sign:1,y0:0}
 const p=buildPath([c],{i:0},{i:1})
 assert.equal(p[1].s,80);assert.equal(p[1].x,1.5)
 assert.equal(buildPath([c],{i:1},{i:1}),null)
})
