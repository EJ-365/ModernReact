import test from 'node:test';
import assert from 'node:assert/strict';
import { createHoustonTraffic } from '../src/render/houston-traffic.js';

function frame(pts) {
  const n = pts.length / 2, nx = new Float32Array(n), nz = new Float32Array(n), m = new Float32Array(n).fill(1), cum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
    const dx = pts[2 * i1] - pts[2 * i0], dz = pts[2 * i1 + 1] - pts[2 * i0 + 1], l = Math.hypot(dx, dz) || 1;
    nx[i] = -dz / l; nz[i] = dx / l;
    if (i) cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  }
  return { n, pts, ys: null, nx, nz, m, cum };
}
function seeded(s) { return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const way = (p, extra) => ({ r: { h: 'motorway', l: 3, w: 14, o: 1, r: 'I 10', ...extra }, f: frame(p), ys: null, cy: 0.16 });

test('v2 traffic: cars fill lanes, move at speed, never overlap, hand over between ways', () => {
  const net = [way([0, 0, 1000, 0, 2000, 0]), way([2000, 0, 3000, 0, 4000, 0]), way([2000, 0, 2400, 300], { h: 'motorway_link', l: 1, w: 5 })];
  const T = createHoustonTraffic({
    net, k: 1, offset: 60, rand: seeded(7), budget: 800,
    env: { cong: () => ({ cong: 0.1, mph: null }), headway: () => 1.6 },
    mkCar: () => ({ type: { len: 4.8 }, len: 6.1 }),
  });
  T.tick(0.016, 2000, 0, 800);
  assert.ok(T.stats.cars > 40, 'seeded ' + T.stats.cars);
  let sumV = 0, n = 0;
  for (let f = 0; f < 600; f++) T.tick(0.05, 2000, 0, 800);
  for (const c of T.active) for (const lane of c.lanes) {
    for (let i = 1; i < lane.length; i++) assert.ok(lane[i].u - lane[i - 1].u >= (lane[i].len + lane[i - 1].len) / 2 - 0.01, 'overlap');
    for (const car of lane) { sumV += car.v; n++; assert.ok(car.li < c.nl); }
  }
  const avgMph = sumV / n / 0.44704;
  assert.ok(avgMph > 35 && avgMph < 75, 'avg mph ' + avgMph);
  const pos = [];
  T.forEach((car) => pos.push(car));
  assert.ok(pos.every((c) => Number.isFinite(c._px) && Math.abs(c._pz) < 320), 'positions on road');
  /* lane centres sit inside the carriageway */
  for (const c of pos.filter((c) => c.c.w === net[0])) assert.ok(Math.abs(c._pz) <= 7, 'lane ' + c._pz);
});

test('v2 traffic: congestion slows cars and packs them tighter', () => {
  const run = (cong) => {
    const T = createHoustonTraffic({
      net: [way([0, 0, 3000, 0])], rand: seeded(3), budget: 2000,
      env: { cong: () => ({ cong, mph: null }), headway: () => 1.6 }, mkCar: () => ({ type: { len: 4.8 }, len: 6.1 }),
    });
    T.tick(0.016, 1500, 0, 900);
    for (let f = 0; f < 200; f++) T.tick(0.05, 1500, 0, 900);
    let v = 0, n = 0; for (const c of T.active) for (const l of c.lanes) for (const car of l) { v += car.v; n++; }
    return { n, mph: v / n / 0.44704 };
  };
  const free = run(0.05), jam = run(0.9);
  assert.ok(jam.mph < free.mph * 0.4, JSON.stringify({ free, jam }));
  assert.ok(jam.n > free.n * 1.5, JSON.stringify({ free, jam }));
});

test('v2 traffic: cars stop at red OSM signals, queue, and go on green', () => {
  const net = [way([0, 0, 250, 0, 500, 0, 750, 0, 1000, 0], { h: 'primary', l: 2, w: 8, o: 'yes', r: '' })];
  const T = createHoustonTraffic({
    net, k: 1, offset: 60, rand: seeded(3), budget: 400,
    env: { cong: () => ({ cong: 0, mph: null }), headway: () => 1.5 },
    mkCar: () => ({ len: 4.8 }),
  });
  T.setSignals([[500, 0]]);
  assert.equal(T.stats.signalled, 1);
  T.tick(0.016, 500, 0, 600);
  let queued = 0, redRuns = 0, moved = 0;
  const prev = new Map();
  for (let f = 0; f < 3000; f++) {
    T.tick(0.05, 500, 0, 600);
    let st = 'g'; T.signalsNear(500, 0, 50, (...a) => { st = a[7]; });
    let q = 0;
    for (const c of T.active) for (const lane of c.lanes) for (const car of lane) {
      const p = prev.get(car);
      if (car.v < 0.3 && car.u > 380 && car.u < 494) q++;
      if (p && p.u < 491 && car.u >= 494 && st === 'r' && p.v < 2) redRuns++;
      if (p && p.u < 494 && car.u >= 494) moved++;
      prev.set(car, { u: car.u, v: car.v });
    }
    queued = Math.max(queued, q);
  }
  assert.ok(queued >= 2, 'queue at red ' + queued);
  assert.equal(redRuns, 0, 'stopped cars never start on red');
  assert.ok(moved > 10, 'cars pass on green ' + moved);
});

test('v2 traffic: streets keep their own share of cars next to a busy freeway', () => {
  const net = [way([0, 0, 2000, 0, 4000, 0])];
  for (let i = 0; i < 8; i++) net.push(way([i * 400, 100, i * 400, 600], { h: 'residential', l: 2, w: 7, o: '', r: '' }));
  const T = createHoustonTraffic({
    net, k: 1, offset: 60, rand: seeded(11), budget: 120,
    env: { cong: () => ({ cong: 0.4, mph: null }), headway: () => 1.4 },
    mkCar: () => ({ len: 4.8 }),
  });
  for (let f = 0; f < 400; f++) T.tick(0.05, 1500, 300, 800);
  let s = 0, m = 0;
  for (const c of T.active) for (const lane of c.lanes) for (const car of lane) if (car.c.street) s++; else m++;
  assert.ok(s >= 3, 'street cars ' + s);
  assert.ok(m > 40, 'freeway cars ' + m);
});

function streetRun(){
  const stopSigns=[];
  const T=createHoustonTraffic({net:[way([0,0,250,0,500,0],{h:'primary',n:'Oak',l:1,w:5,o:'yes'})],stopSigns,rand:seeded(3),mkCar:()=>({len:5})});
  T.tick(.01,250,0,600);
  const c=T.carriageways[0], lane=c.lanes[0], car=lane.at(-1);
  lane.splice(0,lane.length-1);
  return {T,c,car,stopSigns};
}
test('late loaded STOP requires a full pause before leaving',()=>{
  const {T,c,car,stopSigns}=streetRun();
  T.addTile('after-stop',[way([500,0,1000,0],{h:'primary',n:'Oak',l:1,w:5,o:'yes'})]);
  stopSigns.push({x:500,z:0,tx:1,tz:0,name:'Oak'});
  car.u=470;car.v=8;
  let stopped=0;
  for(let i=0;i<350 && car.u<496;i++){
    T.tick(.05,250,0,600);
    if(car.u<495 && car.v<.3) stopped++;
  }
  assert.ok(stopped>=24);
  assert.ok(car.u>=496);
});
test('both driving modes stop before a close red, brake on early amber and resume on green',()=>{
  const old=globalThis.window;
  try{
    for(const mode of [false,true]){
      globalThis.window={HTS_HOU_DRIVE:mode};
      const {T,c,car}=streetRun();
      T.setSignals([[250,0]]);
      const line=c.stops[0];
      Object.assign(car,{hs:1,hAg:1.25,hT:.6,hRun:true,u:line.u-35,v:10});
      line.off=31;
      T.tick(.2,250,0,600);
      assert.ok(car.v<10);
      car.u=line.u-3;car.v=16;line.off=40;
      T.tick(.4,250,0,600);
      assert.ok(car.u+2.5<line.u && car.v===0);
      line.off=0;
      T.tick(2,250,0,600);
      assert.ok(car.u>line.u);
    }
  }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old}
});
test('turning Houston mode off restores normal target speed on an open road',()=>{
  const old=globalThis.window;
  try{
    globalThis.window={HTS_HOU_DRIVE:true};
    const {T,c,car}=streetRun();
    c.v0*=.8; c.congT=100; // Allow faster drivers room below the posted limit.
    Object.assign(car,{hs:1,hAg:1.2,hT:.6,u:100,v:c.v0,aggr:1});
    T.tick(1,250,0,600);
    assert.ok(car.v>c.v0);
    const fast=car.v;
    globalThis.window.HTS_HOU_DRIVE=false;
    T.tick(1,250,0,600);
    assert.ok(car.v<fast);
  }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old}
});

test('moving traffic search retains all local roads across cache boundaries',()=>{
 const net=Array.from({length:1200},(_,i)=>{const x=(i%40-20)*100,z=(Math.floor(i/40)-15)*100;return way([x,z,x+90,z]);});
 const T=createHoustonTraffic({net,k:1,offset:60,rand:seeded(7),budget:800,env:{cong:()=>({cong:.1,mph:null}),headway:()=>1.6},mkCar:()=>({type:{len:4.8},len:6.1})});
 T.tick(.016,0,0,800);
 assert.ok(T.nearby(0,0,200).length<T.active.size);
 for(const x of [0,63,64,65,200,140,0]){
  const inside=c=>c.x0<=x+200&&c.x1>=x-200&&c.z0<=200&&c.z1>=-200;
  assert.deepEqual([...T.nearby(x,0,200)].filter(inside),[...T.active].filter(inside));
 }
});

test('car stays full size at a nearby missing connection and continues when loaded',()=>{
 const T=createHoustonTraffic({net:[way([0,0,500,0])],k:1,offset:60,rand:seeded(7),budget:100,
 env:{cong:()=>({cong:.1,mph:null}),headway:()=>1.6},mkCar:()=>({type:{len:4.8},len:6.1})});
 T.tick(.016,490,0,100);
 const c=[...T.active][0],lane=c.lanes.find(l=>l.length),car=lane.at(-1);
 car.u=491;car.v=5;
 for(let i=0;i<100;i++)T.tick(.05,490,0,100);
 T.forEach(()=>{});
 assert.ok(lane.includes(car));assert.equal(car._sc,1);
 T.addTile('east',[way([500,0,1000,0])]);
 for(let i=0;i<180;i++)T.tick(.05,490,0,100);
 assert.notEqual(car.c,c);
});
test('side street joins the middle of an unsplit road when the gap clears',()=>{
 const {T,c,car}=streetRun();
 car.u=473;car.v=6;
 const road=way([500,-200,500,0,500,200],{h:'primary',l:1,w:5,o:'yes'});
 T.addTile('cross',[road]);
 for(let i=0;i<14;i++)T.tick(.05,490,0,100);
 const target=T.carriageways.find(d=>d.w===road),lane=target.lanes[0];
 const block=lane[0];assert.ok(block);lane.splice(1);block.u=200;block.v=0;
 for(let i=0;i<160;i++){block.u=200;block.v=0;T.tick(.05,490,0,100)}
 assert.equal(car.c,c);assert.ok(car.u<498);
 lane.splice(0);
 for(let i=0;i<180&&car.c===c;i++)T.tick(.05,490,0,100);
 assert.equal(car.c,target);assert.ok(car.u>=200&&car.u<202);
 assert.ok(lane.includes(car));assert.ok(lane.every((v,i)=>!i||v.u>lane[i-1].u));
});
test('grade separated crossing never becomes an exit',()=>{
 const {T,c,car}=streetRun();
 car.u=480;car.v=5;
 const road=way([500,-200,500,0,500,200],{h:'primary',l:1,w:5,o:'yes'});
 road.f.ys=[7,7,7];T.addTile('bridge',[road]);
 for(let i=0;i<200;i++)T.tick(.05,490,0,100);
 assert.equal(car.c,c);assert.equal(car.entry,null);
});
test('a stopped lead car reconsiders a blocked branch without disappearing',()=>{
 const {T,c,car}=streetRun();
 const branch=(x,z)=>way([500,0,x,z],{h:'primary',l:1,w:5,o:'yes'});
 T.addTile('fork',[branch(700,0),branch(500,200),way([500,200,500,400]),way([700,0,900,0])]);
 for(let i=0;i<14;i++)T.tick(.05,490,0,100);
 const blocked=c.next.find(o=>o.c.t0[0]===1).c,open=c.next.find(o=>o.c.t0[1]===1).c;
 const obstacle=blocked.lanes[0][0];blocked.lanes[0].splice(1);
 car.u=493;car.v=0;car.nx=blocked;
 for(let i=0;i<410&&car.c===c;i++){
   obstacle.u=1;obstacle.v=0;open.lanes[0].length=0;
   T.tick(.05,490,0,100);
 }
 assert.equal(car.c,open);assert.ok(open.lanes[0].includes(car));
});
test('green light holds a driver until the exit has enough room',()=>{
 const {T,c,car}=streetRun();
 T.setSignals([[250,0]]);
 const line=c.stops[0];line.off=0;
 Object.assign(car,{u:line.u-4,v:0});
 const queued={...car,u:258,v:0};
 c.lanes[0].push(queued);
 for(let i=0;i<30;i++){
   queued.u=258;queued.v=0;
   T.tick(.05,250,0,600);
   assert.ok(car.u+car.len/2<=line.u);
 }
 queued.u=310;
 for(let i=0;i<80;i++)T.tick(.05,250,0,600);
 assert.ok(car.u>250);
});
test('signal arm is perpendicular to its stop-line segment on a bend',()=>{
 const T=createHoustonTraffic({net:[way([0,0,100,0,200,100,300,100],{h:'primary',l:1,w:6,o:'yes'})],rand:seeded(2),mkCar:()=>({len:5})});
 T.setSignals([[200,100]]);T.tick(.01,200,100,600);
 let seen=false;
 T.signalsNear(200,100,100,(x,y,z,ix,iz,tx,tz)=>{
   seen=true;assert.ok(Math.abs(ix*tx+iz*tz)<1e-6);
 });
 assert.ok(seen);
});
test('queue on a straight continuation allows an empty parallel lane',()=>{
 const {T,c,car}=streetRun();
 const road=way([500,0,1000,0],{h:'primary',l:2,w:9,o:'yes'});
 T.addTile('straight',[road]);
 car.u=470;car.v=5;
 for(let i=0;i<14;i++)T.tick(.05,490,0,100);
 const target=T.carriageways.find(d=>d.w===road);
 const block=target.lanes[0][0];target.lanes[0].splice(1);target.lanes[1].splice(0);
 car.nx=target;
 for(let i=0;i<180&&car.c===c;i++){
   block.u=2;block.v=0;T.tick(.05,490,0,100);
 }
 assert.equal(car.c===target,true);assert.equal(car.li,1);
});
test('a school bus waits outside an occupied T junction then joins the cross street',()=>{
 const {T,c,car}=streetRun();
 Object.assign(car,{school:true,len:13,u:452,v:8});
 const road=way([500,-200,500,0,500,200],{h:'primary',l:1,w:12,o:'yes'});
 T.addTile('junction',[road]);
 for(let i=0;i<14;i++)T.tick(.05,490,0,100);
 const target=T.carriageways.find(d=>d.w===road),lane=target.lanes[0];
 const block=lane[0];lane.splice(1);
 for(let i=0;i<200;i++){
   block.u=200;block.v=0;T.tick(.05,490,0,100);
   assert.ok(car.u+car.len/2<=494);
 }
 assert.ok(car.c===c&&car.v<.2);
 for(let i=0;i<240&&car.c===c;i++){lane.length=0;T.tick(.05,490,0,100)}
 assert.ok(car.c===target&&lane.includes(car));
});
test('turning off school service removes only school buses from traffic counts',()=>{
 const {T,c,car}=streetRun();
 const before=T.stats.cars;
 car.school=true;
 const ordinary={...car,school:false,metro:'local'};
 c.lanes[0].push(ordinary);
 T.removeSchoolBuses();T.removeSchoolBuses();
 assert.equal(T.stats.cars,before-1);
 assert.ok(!c.lanes[0].includes(car)&&c.lanes[0].includes(ordinary));
});

test('stopped traffic passes an isolated disabled vehicle on a signalized road',()=>{
 const T=createHoustonTraffic({net:[way([0,0,500,0,1000,0],{h:'primary',l:2,w:8.2})],rand:seeded(7),mkCar:()=>({len:5})});
 T.tick(.05,200,0,400);
 T.setSignals([[500,0]]);
 const c=T.carriageways[0],lane=c.lanes[0],driver=lane[0],disabled=lane[1];
 lane.splice(2);c.lanes[1].length=0;
 Object.assign(driver,{u:190,v:0});Object.assign(disabled,{u:198,v:0});
 for(let i=0;i<300;i++){
   disabled.u=198;disabled.v=0;
   T.tick(.05,200,0,400);T.forEach(()=>{},.05);
 }
 assert.equal(driver.li,1);assert.ok(driver.u>210);assert.ok(Number.isFinite(driver.turnAt));
});
test('active barriers are lane specific, clearable, and ignore elevated crossings',()=>{
 const T=createHoustonTraffic({net:[way([0,0,1000,0],{h:'primary',l:2,w:8.2})],rand:seeded(7),mkCar:()=>({len:5})});
 T.tick(.05,200,0,400);
 const c=T.carriageways[0],driver=c.lanes[0][0];
 c.lanes[0].splice(1);c.lanes[1].length=0;
 const barrier={x:220,z:1.75,y:0,fx:1,fz:0,radius:6};
 T.setBlocks([barrier,{...barrier,y:8}]);
 assert.equal(c.obstacles.length,1);assert.equal(c.obstacles[0].lane,0);
 Object.assign(driver,{u:168,v:8});
 for(let i=0;i<160;i++){T.tick(.05,200,0,400);T.forEach(()=>{},.05)}
 assert.equal(driver.li,1);assert.ok(driver.u>220);
 T.setBlocks([]);assert.equal(c.obstacles,null);
});

test('a queue can clear a persistent stalled car one driver at a time',()=>{
 const T=createHoustonTraffic({net:[way([0,0,2000,0],{l:2,w:8.2})],rand:seeded(9),mkCar:()=>({len:5})});
 T.tick(.05,400,0,200);
 const c=T.carriageways[0],lane=c.lanes[0];
 c.lanes[1].length=0;lane.splice(7);
 const disabled=lane.at(-1),followers=lane.slice(0,-1);
 assert.equal(followers.length,6);
 lane.forEach((v,i)=>Object.assign(v,{u:350+8*i,v:0}));
 for(let i=0;i<800;i++){
   disabled.u=398;disabled.v=0;
   T.tick(.05,400,0,200);T.forEach(()=>{},.05);
 }
 assert.ok(followers.every(v=>v.u>410),followers.map(v=>v.u).join(','));
});

import {roadMph} from '../src/render/houston-traffic.js';
import {signal,flashing} from '../src/render/indicators.js';
import {houDriveFactor} from '../src/route/houston-route.js';
test('posted speeds override modeled defaults',()=>{
 assert.equal(roadMph({h:'primary',maxspeed:'25 mph'}),25);
 assert.equal(roadMph({h:'motorway',maxspeed:'100'}),62);
 assert.equal(roadMph({h:'residential'}),30);
});
test('Houston winter and summer weekday 7:15 am use same local peak',()=>{
 for(const t of ['2026-01-12T13:15Z','2026-07-13T12:15Z'])assert.equal(houDriveFactor(new Date(t)),.48);
});
test('indicators alternate and follow lane direction',()=>{
 const car={};signal(car,0,1,100);
 assert.equal(flashing(car,100),1);assert.equal(flashing(car,450),0);
 signal(car,1,0,800);assert.equal(flashing(car,900),-1);
});
