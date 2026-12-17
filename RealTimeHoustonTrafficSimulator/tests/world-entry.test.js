import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('world icon and map share the Houston renderer and bundled coastlines',()=>{
 const app=source('src/app-main.js'),world=source('src/world/index.js');
 assert.match(app,/import \* as integratedWorld from '.\/world\/index.js'/);
 assert.match(app,/openWorldMap\(\{fly:true\}\)/);
 assert.match(world,/canvas = opts.canvas; renderer = opts.renderer/);
 assert.ok(JSON.parse(source('src/world/land.json')).rings.length>0);
 assert.ok(!world.includes('fetch(\'/data/world/land.json'));
});
