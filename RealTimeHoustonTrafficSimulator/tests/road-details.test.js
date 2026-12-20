import test from 'node:test';
import assert from 'node:assert/strict';
import {alignStripes,boulevardRow} from '../src/render/road-details.js';
import fs from 'node:fs';
import * as THREE from 'three';
test('dashes cross simple freeway splits and reset at a branch',()=>{
 const a={o:1,h:'motorway',p:[0,0,17,0]},b={...a,p:[17,0,36,0]},c={...a,p:[36,0,80,0]};
 alignStripes([b,c,a],new Map([[17,[a,b]],[36,[b,c,{}]]]),x=>x);
 assert.ok(Math.abs(b.stripeStart-4.8)<.001);assert.equal(c.stripeStart,undefined);
});
test('boulevard planting keeps intersection ends open and avoids bridges',()=>{
 const r={p:[0,0,10,0,100,0],n:'Bellaire Blvd',h:'primary',w:12};
 const pts=[];
 boulevardRow(r,(x,z)=>pts.push([x,z]));
 assert.equal(pts.length,8);
 for(const [x,z] of pts)assert.ok(x>=18&&x<=82&&Math.abs(z)>10);
 for(const more of [{j:1},{b:1},{h:'motorway'},{n:'Elm Drive'}])boulevardRow({...r,...more},()=>assert.fail());
});
test('low beams peak near the car and fade to zero',()=>{
 const src=fs.readFileSync('src/tour.js','utf8');
 const context={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(img){this.img=img}};
 const document={createElement:()=>({getContext:()=>context})};
 context.createRadialGradient=()=>({addColorStop(){}});
 context.fillRect=()=>{};
 const body=src.slice(src.indexOf('const beamLength='),src.indexOf('export function createTour('));
 new Function('THREE','document',body+'return headlightTextures()')(THREE,document);
 const a=context.img.data;
 const center=j=>a[4*(128*j+64)+3];
 assert.ok(center(80)>center(180)&&center(180)>center(240));
 assert.equal(center(255),0);
});
