import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {closeUps,residentialStyle,urbanStyle} from '../src/render/houston-neighborhoods.js';
import {uptown} from '../src/render/uptown.js';
const read=f=>JSON.parse(readFileSync('public/data/houston/'+f+'.json'));
test('new views land in Houston with local street data',()=>{
 const {layers}=read('tiles/index');
 assert.equal(new Set(closeUps.map(row=>row[0])).size,10);
 for(const [id,label,x,z] of closeUps){
   const k=Math.floor(x/4000)+'_'+Math.floor(z/4000);
   assert.ok(layers.minor.includes(k),label);
   assert.ok(['minor','local'].flatMap(layer=>read('tiles/'+layer+'/'+k).roads).some(({p})=>p.some((v,i)=>!(i%2)&&Math.hypot(x-v,z-p[i+1])<170)),id);
 }
});
test('neighborhood profiles respect building scale and names',()=>{
 assert.equal(residentialStyle(-9797,510,24,22,7),'tanglewood');
 assert.equal(residentialStyle(-9975,-533,24,22,7),'broad');
 assert.equal(residentialStyle(-9797,510,25,25,45),'');
 assert.equal(residentialStyle(-11110,5000,33,22,7),'garden');
 assert.equal(residentialStyle(-2636,-3670,11,19,5),'heights');
 assert.equal(urbanStyle(29.762,-95.362,'low',23,'',.2,1),3);
 assert.equal(urbanStyle(29.762,-95.362,'low',23,'Church',.2,0),0);
});
test('street trees are instanced with reduced density in eco mode',()=>{
 for(const k of ['-3_0','-1_-1','0_0']){
   const {roads}=read('tiles/minor/'+k);
   const rows=uptown(roads,false),eco=uptown(roads,false,true);
   assert.ok(rows.isInstancedMesh&&rows.count>=eco.count);
   assert.ok(rows.geometry.index.count<=180);
   assert.ok(rows.instanceMatrix.array.every(Number.isFinite));
 }
});
