import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const dir='public/data/houston/blocks/';
const index=JSON.parse(readFileSync(dir+'index.json'));
test('All Houston building tiles are intact and have valid dimensions',()=>{
 let count=0;
 for(const file of index.files){
  const b=readFileSync(dir+file);
  assert.equal(b.length%16,0);
  for(let i=0;i<b.length;i+=16){
    assert.ok(b.readUInt16LE(i)<=40000&&b.readUInt16LE(i+2)<=40000);
    assert.ok(b.readUInt16LE(i+4)>0&&b.readUInt16LE(i+6)>0);
    assert.ok(Math.abs(b.readInt16LE(i+12))<=31416&&(b.readUInt16LE(i+14)&8191)<=4500);
    count++;
  }
 }
 assert.equal(count,index.total);
});
test('Houston Heights has mapped lots on both sides of Cortlandt Street',()=>{
 const b=readFileSync(dir+'-1_-1.bin');
 let east=0,west=0;
 for(let i=0;i<b.length;i+=16){
  const x=b.readUInt16LE(i)*.1-4000,z=b.readUInt16LE(i+2)*.1-4000;
  if(Math.abs(x+2405)<35&&Math.abs(z+3600)<85){
    if(x<-2405)west++;else east++;
  }
 }
 assert.ok(east>=5&&west>=5);
});
