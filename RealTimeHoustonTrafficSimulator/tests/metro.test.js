import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {createInstanceCuller} from '../src/render/instance-cull.js'
import {weatherRows} from '../src/feeds/weather-path.js'
import {positionTime} from '../src/feeds/air-time.js'
import {mapTranStarRoadId,mapTranStarDirSign} from '../src/feeds/transtar-map.js'
import {applyTranStarTravelTimes} from '../src/feeds/transtar-apply.js'
test('1,000 scene tile switches release pending and settled meshes',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const c=createInstanceCuller({scene,camera,minCount:1,settleMs:0,scanEveryMs:0})
 const g=new T.BoxGeometry(),m=new T.MeshBasicMaterial()
 for(let i=0;i<1000;i++){
  const tile=new T.Group(),mesh=new T.InstancedMesh(g,m,128)
  tile.add(mesh);scene.add(tile);c.update(5000)
  if(i%2)c.update(5000)
  scene.remove(tile);mesh.dispose();c.update(5000)
  assert.equal(c.info().pending+c.size,0)
 }
})
test('Open-Meteo handles blocked proxy, HTML errors and stale readings',async()=>{
 const url='/api/openmeteo/v1/forecast?latitude=29.7&longitude=-95.3'
 const row={current:{time:new Date().toISOString().slice(0,16),temperature_2m:60,weather_code:0},utc_offset_seconds:0}
 for(const bad of [new Response('denied',{status:403}),new Response('<html>'),Response.json({...row,utc_offset_seconds:3600})]){
 const paths=[]
 const got=await weatherRows(url,async path=>{paths.push(path);return paths.length===1?bad:Response.json(row)})
 assert.equal(got.current.temperature_2m,60);assert.match(paths[1],/^https:\/\/api.open-meteo.com/)
 }
 await assert.rejects(weatherRows(url,async()=>Response.json({current:{temperature_2m:null}})))
})
test('Flights reject old positions in either provider time format',()=>{
 const t=Date.now()
 assert.equal(positionTime(t/1000,8,t),t-8000)
 assert.equal(positionTime(t,131,t),0)
 assert.equal(positionTime(t-130000,0,t),0)
})
test('TranStar matches freeway, direction, route miles and endpoints',()=>{
 const title='IH-10 Katy Eastbound from Barker-Cypress to Beltway 8-West'
 assert.equal(mapTranStarRoadId(title),'i10')
 assert.equal(mapTranStarDirSign(title,'i10'),1)
 assert.equal(mapTranStarDirSign(title.replace('Eastbound','Westbound'),'i10'),-1)
 const flows=new Map(),deps={flows,findRoadByKey:id=>({def:{id,ff:65}})}
 assert.equal(applyTranStarTravelTimes([{title,desc:'Travel Time: 10 minutes'}],deps),1)
 assert.equal(flows.get('i10_1').cur,49)
 assert.equal(applyTranStarTravelTimes([{title:title+' extension',desc:'Travel Time: 10 minutes'}],deps),0)
})
test('Covers mapped suburban tiles beyond original 32 km cutoff',()=>{
 const root='public/data/houston/',read=f=>JSON.parse(readFileSync(root+f+'.json'))
 const idx=read('blocks/index'),roads=read('tiles/index').layers.local
 assert.ok(idx.total>2200000)
 assert.ok(roads.filter(k=>idx.files.includes(k+'.bin')).length>=765)
 for(const [x,z,,n] of read('places').p.filter(p=>['Katy','Sugar Land','The Woodlands','Pearland','Spring','Humble'].includes(p[3])))assert.ok(idx.files.includes(Math.floor(x/4000)+'_'+Math.floor(z/4000)+'.bin'),n)
})
