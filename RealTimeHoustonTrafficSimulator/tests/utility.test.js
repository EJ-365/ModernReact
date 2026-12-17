import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
test('Utility towers batch nearby infrastructure and skip still frames',async()=>{
 const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
 try{
 const {utilityTowers}=await vite.ssrLoadModule('/src/render/utility-towers.js');
 const sites=JSON.parse(readFileSync('src/render/utility-sites.json'));
 const scene=new Scene(),update=utilityTowers(scene);
 const [x,z]=sites.power[0];
 update({x,z});
 const [cells,grid,wires]=scene.children;
 assert.equal(scene.children.length,3);
 assert.ok(grid.count>=4&&wires.count>=3);
 const v=grid.instanceMatrix.version;
 update({x,z});assert.equal(grid.instanceMatrix.version,v);
 update({x:sites.cell[0][0],z:sites.cell[0][1]});assert.ok(cells.count);
 for(const m of scene.children)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
 update({x:90000,z:90000});assert.ok(scene.children.every(m=>!m.visible));
 }finally{await vite.close()}
});
