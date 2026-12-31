import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('cloud visibility initializes on ground and in flight',()=>{
 const source=readFileSync('src/app-main.js','utf8');
 const code=source.slice(source.indexOf('const cl=wxBlend.cloud,rn='),source.indexOf('const grey=lerp(1,0.55'));
 for(const active of [false,true]){
 const tour={active,state:{kind:'plane'}};
 const result=runInNewContext(code+';amt.ci',{wxBlend:{cloud:1,cLow:1,cHigh:1},window:{HTS_TOUR:tour},HTS_TOUR:tour,THREE:{MathUtils:{smoothstep:()=>1}},document:{getElementById:()=>null},clamp:(x,a,b)=>Math.min(b,Math.max(a,x))});
 assert.equal(result,Number(active));
 }
});
