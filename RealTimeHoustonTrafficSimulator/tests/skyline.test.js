import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {loadOsmCity} from '../src/render/osm-city.js';
import {cityLight} from '../src/render/houston-photo.js';
const pack=JSON.parse(readFileSync(new URL('../public/data/cities/houston/buildings.json',import.meta.url)));
const towers=pack.buildings.filter(b=>b[0]>=45);
async function renderPack(buildings){
  const {fetch,document}=globalThis;
  globalThis.fetch=async()=>Response.json({...pack,buildings});
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},createLinearGradient(){return {addColorStop(){}}}})})};
  try {
    return await loadOsmCity({cityId:'houston',geoToWorld:(a,b)=>({x:(b-pack.origin[1])*96400,z:(pack.origin[0]-a)*111000}),parent:new THREE.Group(),unitsPerMetre:1,hScale:1});
  } finally {globalThis.fetch=fetch;globalThis.document=document}
}
test('Chase Tower has one facade per edge and no secondary vertical surfaces',async()=>{
  const chase=towers.find(b=>b[4]==='JPMorgan Chase Tower');
  const city=await renderPack([chase]);
  assert.equal(city.count,1);
  const glass=city.chunks.find(m=>m.userData.cls==='glass').geometry;
  assert.equal(glass.index.count,6*chase[5].length/2);
  assert.ok(glass.attributes.towerTrim.array.some(x=>x<0));
  for(const m of city.chunks.filter(m=>m.userData.cls==='roof')){
    const a=m.geometry.attributes.position;
    for(let i=0;i<a.count;i++)assert.equal(a.getY(i),chase[0]);
  }
});
test('Houston high rises share filtered day and night detail and reflection pass',async()=>{
  const city=await renderPack(towers);
  assert.ok(city.count>=200);
  const glass=city.facadeMats[0];
  for(const m of city.chunks.filter(m=>m.material===glass)){
    const a=m.geometry.attributes;
    assert.equal(a.towerTrim.count,a.position.count);
    assert.ok(a.towerTrim.array.every(Number.isFinite));
  }
  cityLight().finish(glass);
  const shader={...THREE.ShaderLib.lambert,uniforms:{}};
  glass.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vTowerTrim=towerTrim/);
  for(const pattern of [/fwidth\(coord\)/,/totalEmissiveRadiance\*=/,/skyVariation/])assert.match(shader.fragmentShader,pattern);
  assert.doesNotMatch(shader.fragmentShader,/glintH/);
});
test('Houston street facades fit complete storeys and reuse the two existing wall materials',async()=>{
  const city=await renderPack(pack.buildings.filter(b=>b[0]<45));
  assert.ok(city.count>9000);
  assert.ok(city.chunks.some(m=>m.userData.cls==='garage'));
  const walls=city.chunks.filter(m=>['stone','low'].includes(m.userData.cls));
  assert.equal(new Set(walls.map(m=>m.material)).size,2);
  for(const m of walls){
    const uv=m.geometry.attributes.uv;
    for(let i=0;i<uv.count;i+=4){
      assert.ok(uv.getY(i)>=0 && uv.getY(i+2)<=1 && uv.getY(i+2)>uv.getY(i));
      assert.ok(uv.getX(i+1)>uv.getX(i));
    }
  }
});
test('Williams Tower has a tapered summit, a beacon and a park entrance',async()=>{
 const rows=pack.buildings.filter(a=>a[2]==='#7792ad'&&Math.abs(a[5][0]+2310)<65&&Math.abs(a[5][1]+9150)<70);
 const city=await renderPack(rows);
 assert.ok(city.group.getObjectByName('Williams granite portal'));
 assert.equal(city.group.userData.beacon.visible,false);
 const tower=city.picks.find(a=>a.hM===274);
 assert.equal(tower.y0,261);
 assert.equal(tower.name,'Williams Tower');
 for(const m of city.chunks.filter(m=>m.userData.cls==='glass')){
   const a=m.geometry.attributes;
   assert.equal(a.towerTrim.count,a.position.count);
   assert.ok(a.normal.array.every(Number.isFinite));
   for(let i=0;i<a.position.count;i++)if(a.position.getY(i)===274)
     assert.ok(Math.abs(a.position.getX(i)-tower.cx)<3);
 }
});
test('Williams glass channels stay aligned up the shaft with a shallow roof',async()=>{
 const city=await renderPack(pack.buildings.filter(a=>a[2]==='#7792ad'&&Math.abs(a[5][0]+2310)<65&&Math.abs(a[5][1]+9150)<70));
 const faces=city.chunks.filter(m=>m.userData.cls==='glass');
 const heights=new Set();let grooves=0;
 for(const mesh of faces){
   const {position,towerTrim}=mesh.geometry.attributes;
   for(let i=0;i<position.count;i++){
     heights.add(Math.round(position.getY(i)*10));
     if(towerTrim.getW(i)<0&&position.getY(i)===197)grooves++;
   }
 }
 assert.ok(heights.has(2694)&&heights.has(2740));
 assert.ok(grooves>=80);
});
test('700 Louisiana has three stair-stepped crests and one connected banking hall',async()=>{
 const rows=pack.buildings.filter(a=>a[2]==='#ad5447'&&Math.abs(a[5][1]-320)<50);
 const city=await renderPack(rows);
 assert.deepEqual(city.picks.filter(b=>b.name==='TC Energy Center').map(b=>b.hM).sort((a,b)=>a-b),[40,134,194,238]);
 const granite=city.chunks.filter(m=>m.userData.cls==='granite');
 assert.equal(granite.length,1);
 const pos=granite[0].geometry.attributes.position;
 const heights=new Set();
 for(let i=0;i<pos.count;i++)heights.add(pos.getY(i).toFixed(2));
 for(const h of [134,194,238])for(let step=0;step<=7;step++)
   assert.ok(heights.has((h-3.3-5.35*step).toFixed(2)));
 for(const mesh of city.chunks){
   const g=mesh.geometry;
   assert.ok(g.attributes.position.array.every(Number.isFinite));
   assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
 }
});
test('609 Main facade and roof share the diagonal crown',async()=>{
 const city=await renderPack(towers.filter(a=>a[4]==='609 Main'));
 for(const mesh of city.chunks){
   const p=mesh.geometry.attributes.position;
   const ys=Array.from({length:p.count},(_,i)=>p.getY(i)).filter(y=>y>200);
   assert.equal(Math.max(...ys),230);
   assert.equal(Math.min(...ys),213);
 }
});
test('TC daylight granite uses muted red stone and charcoal blue glass',async()=>{
 const {graniteMaterial}=await import('../src/render/tc-energy.js');
 const original=globalThis.document,paints=[];
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){paints.push(this.fillStyle)},createLinearGradient(){return {addColorStop(_,tone){paints.push(tone)}}}})})};
 try{
   const mat=graniteMaterial(()=>null,1);
   assert.equal(mat.userData.tcGranite,true);
   assert.equal(paints[0],'#79483f');
   assert.ok(paints.includes('#17202a')&&paints.includes('#302328'));
   assert.equal(mat.userData.nightStrength,.46);
   const lit=paints.filter(c=>['#656874','#85633f','#725239'].includes(c)).length;
   assert.ok(lit>15&&lit<46,'lit office count '+lit);
 }finally{globalThis.document=original}
});
