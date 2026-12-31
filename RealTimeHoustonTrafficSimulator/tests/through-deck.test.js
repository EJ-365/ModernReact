import test from 'node:test';
import assert from 'node:assert/strict';
import {joinDecks} from '../src/render/road-alignment.js';
const road=(p,w,h='motorway')=>({p,w,h,o:1});
test('curved freeway across an exit shares edges without bending the ramp',()=>{
 const a=road([-15,0,0,0],18),b=road([0,0,15,2],14),r=road([0,0,12,-5],7,'motorway_link');
 joinDecks([[r,b,a]]);
 assert.equal(a.endDeckWidth,16);
 assert.equal(b.startDeckWidth,16);
 assert.ok(a.endJoin&&a.endJoin===b.startJoin);
 assert.equal(r.startJoin,undefined);
});
test('no guessing at forks or near misses',()=>{
 const a=road([-15,0,0,0],18),b=road([0,0,16,1],14),c=road([0,0,14,3],10);
 joinDecks([[a,b,c],[a,road([.5,0,14,3],10)]]);
 assert.equal(a.endDeckWidth,undefined);
 assert.equal(a.endJoin,undefined);
});
