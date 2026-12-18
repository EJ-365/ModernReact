import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createRainSystem} from '../src/rain.js';
test('rain follows the eye, changes density, falls with wind and clears above deck',()=>{
 const saved=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
 try{
 const eye={x:8100,y:3,z:-7050},scene=new THREE.Scene();
 let n=0;
 const sys=createRainSystem({THREE,scene,roadMats:[],rand:()=>((++n*77)%251)/251,lerp:THREE.MathUtils.lerp,clamp:THREE.MathUtils.clamp,getCam:()=>({target:eye}),getEye:()=>eye,getUnderpasses:()=>[{x:7,z:13}]});
 const step=(rain,night=0)=>sys.update(.016,night,{rain},.22,-.15,null);
 step(.18);const g=sys.rain.geometry,light=g.drawRange.count;
 step(.95,1);assert.ok(g.drawRange.count>light);
 const p=g.attributes.position;
 assert.ok(Math.abs(p.getX(0)-eye.x)<17&&p.getX(1)<p.getX(0)&&p.getZ(1)>p.getZ(0));
 assert.ok(p.getY(1)>p.getY(0)&&p.getY(1)-p.getY(0)<1);
 assert.equal(p.updateRanges[0].count,g.drawRange.count*3);
 eye.y=11000;step(.95);assert.equal(g.drawRange.count,0);
 eye.y=2;step(0);assert.equal(sys.rain.visible,false);
 }finally{globalThis.document=saved}
});
