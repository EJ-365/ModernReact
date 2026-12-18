import test from 'node:test';
import assert from 'node:assert/strict';
import {nearbyStarts,trimStart,pullOut} from '../src/route/departure.js';
const road={h:'residential',sign:1,f:{pts:[0,0,400,0],n:2}};
test('home midway down long block avoids nearby freeway and ramp',()=>{
 const a=nearbyStarts([{...road,h:'motorway'},{...road,link:true},road],200,12);
 assert.equal(a.length,1);assert.equal(a[0].px,200);assert.equal(a[0].t,.5);
 assert.equal(nearbyStarts([road],50,600).length,0);
});
test('reverse street projection and slow pullout start at GPS',()=>{
 const a=nearbyStarts([{...road,sign:-1}],100,12)[0];
 const path=trimStart([{x:400,z:0,y:0},{x:0,z:0,y:0}],a);
 assert.equal(path[0].x,100);
 const p=pullOut(path,{x:100,z:12});
 assert.equal(p[0].z,12);assert.equal(p[0].x,100);assert.equal(p[0].ff,8);
 assert.ok(p.every((v,i)=>!i||v.s>p[i-1].s));
 assert.equal(pullOut(path,{x:100,z:125}),path);
});
import {driveway,joinStreet,advanceApproach} from '../src/route/departure.js';
import {findRoute} from '../src/route/houston-route.js';
test('a missing connection keeps the destination and recovers from current position',()=>{
 const c={h:'residential',street:true,sign:1,from:1,to:2,nl:1,hw:4,laneW:3.5,y0:.25,ff:25,L:400,next:[],f:{n:3,pts:[0,0,200,0,400,0],nx:[0,0,0],nz:[1,1,1],m:[1,1,1]}};
 const T={carriageways:[c,{...c,from:3,to:4,f:{...c.f,pts:[800,0,1000,0,1200,0]}}]};
 const S={p:{x:100,z:85},v:0,odo:0,approach:[{x:100,z:7}]};
 const plan=()=>findRoute(T,S.p.x,S.p.z,1200,0,{local:true,recover:true});
 assert.equal(plan(),null);
 for(let i=0;i<300;i++)advanceApproach(S,1/60);
 assert.ok(S.p.z<85&&S.p.z>65);
 T.carriageways.push({...c,from:2,to:3,f:{...c.f,pts:[400,0,600,0,800,0]}});
 const path=joinStreet(plan(),S.p);
 assert.equal(path[0].z,S.p.z);assert.equal(path.at(-1).x,1200);
 assert.ok(path.every((p,i)=>!i||path[i-1].s<p.s));
});
test('detour around a footprint and reject an impassable approach',()=>{
 const a={x:0,z:0},b={x:80,z:0};
 assert.equal(driveway(a,b,(x,z)=>x>28&&x<52&&Math.abs(z)<5).length,2);
 assert.equal(driveway(a,b,x=>x>20&&x<60),null);
});
