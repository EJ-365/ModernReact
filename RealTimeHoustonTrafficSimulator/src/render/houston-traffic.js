import {postedMph} from './road-alignment.js';
import {follow} from '../engine/runtime.js';
import {directionalLanes} from './road-paint.js';
import {signal} from './indicators.js';
import {assignBlocks,blockGap,isolated,stalledQueue} from './obstructions.js';
import {circleFull,circulatingTraffic,circleAt} from './roundabouts.js';
/**
 * Houston v2 traffic: cars drive the real OSM major network (the same ways houston-roads renders),
 * lane by lane. Lane counts/widths come from OSM, car-following is IDM per lane (no overlaps),
 * cars hand over to the connected way at shared OSM nodes (same route preferred, exits only from
 * the right lane), and ride the exact bridge/ramp deck profile. Speeds follow live probes or
 * modelled congestion via `env`. Only carriageways near the camera are simulated.
 */
/* Houston posted speed limits — TxDOT: urban freeway 65-75 mph, arterials 35-45 mph.
   I-10 Katy is one of the widest freeways in the world (26 lanes) at 75 mph limit. */
const FF = {
  motorway: 65, trunk: 65, primary: 45, motorway_link: 55, trunk_link: 45, primary_link: 35,
  secondary: 40, secondary_link: 35, tertiary: 35, tertiary_link: 28, residential: 30, unclassified: 28, living_street: 15,
};
/* streets: [spacing multiplier, max sim radius]. Lower spacing = more cars on suburb roads. */
const STREET = {
  secondary: [1.25, 5600], secondary_link: [1.6, 5600], tertiary: [1.8, 4800], tertiary_link: [1.8, 4800],
  residential: [2.6, 3800], unclassified: [2.4, 3600], living_street: [5.5, 2200],
};
const oneWay = (o) => !!o && o !== '0' && o !== 'no' && o !== '-1';
const MPH = 0.44704;
/* Texan driving style: aggressive following (shorter headway, higher decel comfort) */
const IDM = { a: 2.0, b: 2.8, s0: 1.8, T: 1.05 };
/* Houston rush hours: 7-9am and 4-7pm Central time */
/* Optional simulated driver mix, not measured prevalence. */
const HOU = () => typeof window !== 'undefined' && !!window.HTS_HOU_DRIVE;
function houStyle(car, r) {
  car.hs = r() < 0.24 ? 1 : 0;
  if (car.hs) { car.hT = 0.95 + r() * 0.35; car.hAg = 1.02 + r() * 0.08;  }
}
// Prefer explicit speed tags. Class defaults are estimates for untagged roads.
export function roadMph(r){
  if(r.j)return 15;
  return postedMph(r)||FF[r.h]||35;
}
const nodeKey = (x, z) => `${Math.round(x * 0.5)},${Math.round(z * 0.5)}`;
const CELL = 1000;
/* signal timing: two-phase (E-W / N-S approaches), shared offset per intersection cluster */
const CYC = 72, GREEN = 31, AMBER = 3.5, SIG_SNAP = 7, STOP_BACK = 6.5;

function tangentAt(f, i0, i1) {
  const dx = f.pts[2 * i1] - f.pts[2 * i0], dz = f.pts[2 * i1 + 1] - f.pts[2 * i0 + 1], l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}

export function createHoustonTraffic({ net, stopSigns = [], k = 1, kv = k, offset = 60, baseY = 0, env, mkCar, rand = Math.random, budget = 5000 }) {
  const X = (x) => (x - offset) * k + offset;
  const active = new Set();
  // Cache references, never vehicle positions or signal phases. Expand the
  // window by 64 m so it remains complete while the camera travels within it.
  let revision=0;
  function localRoads(){
    const list=[];
    let last=-1,x0=0,z0=0,r0=0;
    return (x,z,r)=>{
      if(k!==1||r>400)return active;
      if(last===revision&&r<=r0&&Math.abs(x-x0)<=64&&Math.abs(z-z0)<=64)return list;
      last=revision;x0=x;z0=z;r0=r;list.length=0;
      const d=r+64;
      for(const c of active)if(c.x0<=x+d&&c.x1>=x-d&&c.z0<=z+d&&c.z1>=z-d)list.push(c);
      return list;
    };
  }
  const nearby=localRoads(),signalsInRange=localRoads(),probesInRange=localRoads();
  const blockRoads=localRoads();
  let assigned=new Map(),blockKey='';
  function setBlocks(points){
    if(!points.length&&!assigned.size)return;
    const key=revision+'|'+points.map(p=>[p.x,p.y,p.z,p.fx,p.fz,p.radius].join(',')).join(';');
    if(key===blockKey)return;
    blockKey=key;
    for(const c of assigned.keys())c.obstacles=null;
    assigned=assignBlocks(points,blockRoads);
    for(const [c,list] of assigned)c.obstacles=list;
  }
  const stats = { carriageways: 0, active: 0, cars: 0, spawned: 0, removed: 0, waits: 0, laneChanges: 0, keepRight: 0, recovered:0, retiredEnds:0, clearedLocks:0 };
  const sig = { grid: new Map(), n: 0 };
  let topology=0;
  const C = [], byFrom = new Map(), byTo = new Map(), grid = new Map(), tagged = new Map();
  const push = (m, key, c) => { let l = m.get(key); if (!l) m.set(key, (l = [])); l.push(c); };
  const pull = (m, key, c) => { const l = m.get(key); if (!l) return; const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); if (!l.length) m.delete(key); };
  function cellsOf(c, fn) {
    for (let gx = Math.floor(c.x0 / CELL); gx <= Math.floor(c.x1 / CELL); gx++) for (let gz = Math.floor(c.z0 / CELL); gz <= Math.floor(c.z1 / CELL); gz++) fn(gx + ',' + gz);
  }
  /** OSM highway=traffic_signals nodes sit on way vertices: give each carriageway its signal stop lines */
  function findStops(c) {
    c.stops = null;
    if (!sig.n || c.h === 'motorway') return;
    const f = c.f, n = f.n;
    for (let i = 0; i < n; i++) {
      const x = f.pts[2 * i], z = f.pts[2 * i + 1];
      if(circleAt(x,z)&&!sig.grid.get(Math.floor(x/50)+","+Math.floor(z/50))?.some(q=>Math.hypot(q[0]-x,q[1]-z)<1))continue;
      let hit = null;
      for (let gx = -1; gx <= 1 && !hit; gx++) for (let gz = -1; gz <= 1 && !hit; gz++) {
        for (const q of sig.grid.get((Math.floor(x / 50) + gx) + ',' + (Math.floor(z / 50) + gz)) || []) if (Math.hypot(q[0] - x, q[1] - z) < SIG_SNAP) { hit = q; break; }
      }
      if (!hit) continue;
      const u = c.sign > 0 ? f.cum[i] : c.L - f.cum[i];
      if (u < STOP_BACK + 3) continue;
      const j0 = Math.max(0, i - 1), j1 = Math.min(n - 1, i + 1);
      const tx = f.pts[2 * j1] - f.pts[2 * j0], tz = f.pts[2 * j1 + 1] - f.pts[2 * j0 + 1];
      (c.stops || (c.stops = [])).push({ u: Math.min(c.L, u) - STOP_BACK, axis: Math.abs(tx) >= Math.abs(tz) ? 0 : 1, off: hit[2], x, z });
    }
    if (c.stops) { c.stops.sort((a, b) => a.u - b.u); for (let i = c.stops.length - 1; i > 0; i--) if (c.stops[i].u - c.stops[i - 1].u < 12) c.stops.splice(i, 1); }
  }
  /** signals: [[x,z],...] in the road frame (metres). Nearby nodes of one junction share a phase offset. */
  function setSignals(list) {
    sig.grid.clear(); sig.n = 0;
    const centers = new Map();
    for (const [x, z] of list) {
      const ck = Math.floor(x / 90) + ',' + Math.floor(z / 90);
      let off = null;
      for (let gx = -1; gx <= 1 && off == null; gx++) for (let gz = -1; gz <= 1 && off == null; gz++) {
        const k2 = (Math.floor(x / 90) + gx) + ',' + (Math.floor(z / 90) + gz);
        for (const q of centers.get(k2) || []) if (Math.hypot(q[0] - x, q[1] - z) < 75) { off = q[2]; break; }
      }
      if (off == null) {
        off = (((Math.imul(Math.round(x) | 0, 73856093) ^ Math.imul(Math.round(z) | 0, 19349663)) >>> 0) % 1000) / 1000 * CYC;
        let l = centers.get(ck); if (!l) centers.set(ck, (l = [])); l.push([x, z, off]);
      }
      const g = Math.floor(x / 50) + ',' + Math.floor(z / 50);
      let l = sig.grid.get(g); if (!l) sig.grid.set(g, (l = [])); l.push([x, z, off]);
      sig.n++;
    }
    for (const c of C) { findStops(c); attach(c); for(const lane of c.lanes||[]) for(const car of lane) car.sk=0; }
    stats.signals = sig.n;
    stats.signalled = C.filter((c) => c.stops).length;
  }
  /** 'g' | 'y' | 'r' for a stop line right now */
  function sigState(st) {
    let t = (simT + st.off) % CYC;
    if (st.axis) t = (t + CYC / 2) % CYC;
    return t < GREEN ? 'g' : t < GREEN + AMBER ? 'y' : 'r';
  }
  function addWays(ways) {
  const made = [];
  for (const w of ways) {
    const f = w.f, n = f.n;
    if (n < 2) continue;
    const L = f.cum[n - 1];
    if (!(L > 2)) continue;
    const r = w.r, rw = +r.w || 7, hw = rw / 2, signed=directionalLanes(r), two=signed<0, nl=Math.abs(signed);
    const laneW = two ? (hw - 0.6) / nl : (rw - 1.2) / nl;
    const st = STREET[r.h];
    const a = nodeKey(f.pts[0], f.pts[1]), b = nodeKey(f.pts[2 * n - 2], f.pts[2 * n - 1]);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { const x = f.pts[2 * i], z = f.pts[2 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    for (const sign of two ? [1, -1] : [1]) {
      const c = {
        w, f, L, sign, nl, laneW, hw, from: sign > 0 ? a : b, to: sign > 0 ? b : a,
        ref: r.r || '', name: r.n || '', link: /_link$/.test(r.h), h: r.h, circle:!!r.j, ff:roadMph(r),
        y0: baseY + (w.cy || 0) * kv, x0, x1, z0, z1,
        t0: sign > 0 ? tangentAt(f, 0, 1) : tangentAt(f, n - 1, n - 2),
        t1: sign > 0 ? tangentAt(f, n - 2, n - 1) : tangentAt(f, 1, 0),
        next: [], prev: [], lanes: null, active: false, feed: false, acc: 0, v0: roadMph(r) * MPH, sp: 60, congT: -1,
        street: !!st, sparse: st ? st[0] : 1, rmax: st ? st[1] : 1e9, stops: null,
      };
      findStops(c); attach(c);
      C.push(c); made.push(c);
      push(byFrom, c.from, c); push(byTo, c.to, c);
      cellsOf(c, (kk) => push(grid, kk, c));
    }
  }
  const link = (c, d) => {
    if (d.w === c.w) return;
    const dot = c.t1[0] * d.t0[0] + c.t1[1] * d.t0[1];
    const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
    if (ang > (c.circle||d.circle?2.5:1.75)) return;
    const lab = c.ref || c.name, dlab = d.ref || d.name;
    c.next.push({ c: d, ang, same: !!lab && lab === dlab });
    d.prev.push(c);
  };
  const fresh = new Set(made);
  for (const c of made) {
    for (const d of byFrom.get(c.to) || []) link(c, d);
    for (const p of byTo.get(c.from) || []) if (!fresh.has(p)) link(p, c);
  }
  stats.carriageways = C.length;
  return made;
  }
  /** streamed street tiles: add their carriageways, and remove them again when the tile unloads */
  function addTile(tag, ways) { topology++; removeTile(tag); tagged.set(tag, addWays(ways)); }
  function removeTile(tag) {
    const list = tagged.get(tag); if (!list) return;
    topology++;tagged.delete(tag);
    const gone = new Set(list);
    for (const c of list) {
      if (c.active) drop(c);
      pull(byFrom, c.from, c); pull(byTo, c.to, c);
      cellsOf(c, (kk) => pull(grid, kk, c));
      for (const p of c.prev) p.next = p.next.filter((o) => !gone.has(o.c));
      for (const o of c.next) o.c.prev = o.c.prev.filter((p) => !gone.has(p));
    }
    let kept=0; for(const c of C)if(!gone.has(c))C[kept++]=c; C.length=kept;
    stats.carriageways = C.length;
  }

  let densF = 1, densS = 1, step = 0, simT = 0, lastAct = -1, total = 0, totS = 0;
  /* roads right around the view fill up first, so exploring downtown/loops shows real traffic, not a thin spread */
  const dOf = (c) => (c.street ? (c.near ? Math.min(1, densS * 2.4) : densS) : (c.near ? Math.min(1, densF * 1.6) : densF));
  const cnt = (c, d) => { total += d; if (c.street) totS += d; };
  const capOf = (c) => (c.street ? total < budget : total - totS < budget - Math.min(budget * 0.4, sWant));
  let sWant = 0;

  function laneOff(c, li) { return c.hw - 0.6 - (li + 0.5) * c.laneW; }
  function pickNext(c, li, car, liveOnly=false) {
    let sum = 0;
    const opts = [];
    const rail = car && car.rail;
    // Prefer connected streets over a loaded dead end. Keep the sole exit
    // available so cars can continue as soon as the adjacent tile arrives.
    const rampOnly=c.next.length&&c.next.every(o=>o.c.link);
    const through=!c.circle&&!rail&&c.next.some(o=>(!car?.school||(!o.c.link&&o.c.h!=='motorway'))&&o.c.active&&o.c.next.length&&(!o.c.link||li===0||c.link||rampOnly));
    for (const o of c.next) {
      if (liveOnly && !o.c.active) continue;
      if(o.c.obstacles&&o.c.nl===1&&c.next.some(n=>n.c.active&&!n.c.obstacles&&
        (!n.c.link||li===0)&&(!car?.school||n.c.h!=='motorway'&&!n.c.link)))continue;
      if(through&&(!o.c.active||!o.c.next.length))continue;
      if (rail && !rail.test(o.c.name)) continue;
      if(car?.school&&(o.c.link||o.c.h==='motorway'))continue;
      let wgt;
      if (o.c.link && !c.link) wgt = li === 0 || rampOnly ? (o.ang < 0.7 ? 1.4 : 0.6) : 0;
      else if (o.same && o.ang < 0.7) wgt = 12;
      else wgt = o.ang < 0.45 ? 5 : o.ang < 1.0 ? 1.2 : 0.35;
      if(c.circle){
        if(!o.c.active)continue;
        wgt=o.c.circle?1:2;
      }
      if (wgt > 0) { opts.push([o.c, wgt]); sum += wgt; }
    }
    if (!opts.length) return null;
    let r = rand() * sum;
    for (const [d, wgt] of opts) { if ((r -= wgt) <= 0) return d; }
    return opts[opts.length - 1][0];
  }
  function refreshCong(c) {
    const f = c.f, mi = (f.n / 2) | 0;
    /* corridor probes describe freeways/arterials only; streets run near their limit, scaled by weather */
    const q = env && !c.street ? env.cong(X(f.pts[2 * mi]), X(f.pts[2 * mi + 1]), c.t0[0], c.t0[1], c) : null;
    const cong = q ? q.cong || 0 : 0;
    let mph = q && q.mph != null ? Math.min(q.mph, c.ff * 1.08) : c.ff * (1 - 0.86 * cong) * (env && env.wx ? env.wx() : 1);
    if(env?.scenario)mph*=1-.8*env.scenario(X(f.pts[2*mi]),X(f.pts[2*mi+1]));
    if (c.link) mph = Math.min(mph, c.ff);
    c.measuredMph=q?.mph>0?q.mph:null;
    c.measuredAt=q?.at||0;
    c.cong = cong;
    c.v0 = Math.max(2.5, c.circle?Math.min(mph,15):mph) * MPH;
    const th = env && env.headway ? env.headway() : 2;
    c.sp = (6.2 + IDM.s0 + c.v0 * th) * (1 + 0.6 * (1 - Math.min(1, cong * 1.6))) * c.sparse * (c.h==='motorway'&&!c.link ? .7 : c.street ? .94 : 1);
  }
  function makeCar(c, li, u, v) {
    const car = mkCar(c.h, c, li);
    car.c = c; car.li = li; car.u = u; car.v = v; car.lat = laneOff(c, li);
    car.len = car.len || 6; car.aggr = car.aggr || 1; car.si = 0; car._st = step; car.cd = simT + 3 + rand() * 6;
    car.nx = pickNext(c, li, car);
    cnt(c, 1); stats.spawned++; car.sk = 0;
    return car;
  }
  function seed(c) {
    c.lanes = [];
    const isolated=c.street&&!c.next.length&&!interiorExit(c);
    for (let li = 0; li < c.nl; li++) {
      const lane = [];
      const dens = dOf(c);
      let u = rand() * c.sp / dens;
      while (!c.circle && u < c.L - 3 && capOf(c)) {
        const v=makeCar(c, li, u, c.v0 * (0.8 + rand() * 0.2));
        const prev=lane[lane.length-1];
        if(prev)u=v.u=Math.max(u,prev.u+(prev.len+v.len)/2+IDM.s0);
        // Keep the crossing clear when a new tile first appears.
        if(c.stops)for(const line of c.stops){
          const end=line.u+(line.stop?10:2*STOP_BACK);
          if(u+v.len/2>line.u && u-v.len/2<end)u=v.u=end+v.len/2+IDM.s0;
        }
        if(u>=c.L){cnt(c,-1);stats.spawned--;break}
        lane.push(v);
        if(isolated)break;
        u += Math.max(lane[lane.length - 1].len + IDM.s0 + 2, c.sp * (0.7 + rand() * 0.6) / dens);
      }
      c.lanes.push(lane);
    }
  }
  function removeSchoolBuses(){
    for(const c of active)for(const lane of c.lanes){
      for(let i=lane.length-1;i>=0;i--)if(lane[i].school){
        lane[i]._dead=true;lane.splice(i,1);cnt(c,-1);stats.removed++;
      }
    }
    stats.cars=total;
  }
  function drop(c) {
    for (const lane of c.lanes || []) { cnt(c, -lane.length); stats.removed += lane.length; }
    c.openEnd=false; c.lanes = null; c.active = false; active.delete(c);revision++;
  }
  function bboxDistanceSq(c, x, z) {
    const dx = Math.max(c.x0 - x, 0, x - c.x1), dz = Math.max(c.z0 - z, 0, z - c.z1);
    return dx*dx+dz*dz;
  }

  function activate(camX, camZ, camR) {
    const mx = (camX - offset) / k + offset, mz = (camZ - offset) / k + offset;
    /* Keep a generous near-camera ring so suburb streets stay populated when zoomed in */
    const R = Math.min(8200, Math.max(2200, camR * 1.85)), Rout = R * 1.25;
    for (const c of active) {
      c.viewDistSq=bboxDistanceSq(c,mx,mz);
      const limit=Math.min(Rout,c.rmax*1.25);
      if(c.viewDistSq>limit*limit)drop(c);
    }
    const cand = [];
    const g0x = Math.floor((mx - R) / CELL), g1x = Math.floor((mx + R) / CELL), g0z = Math.floor((mz - R) / CELL), g1z = Math.floor((mz + R) / CELL);
    for (let gx = g0x; gx <= g1x; gx++) for (let gz = g0z; gz <= g1z; gz++) {
      for (const c of grid.get(gx + ',' + gz) || []) if(!c.active&&!c._seen){
        const limit=Math.min(R,c.rmax);
        c.viewDistSq=bboxDistanceSq(c,mx,mz);
        if(c.viewDistSq<limit*limit){c._seen=true;cand.push(c)}
      }
    }
    for (const c of cand) c._seen = false;
    for (const c of cand) { c.active = true; active.add(c);revision++; refreshCong(c); c.congT = simT + 2 + rand() * 3; }
    let wF = 0, wS = 0;
    for (const c of active) { const w = c.L * c.nl / c.sp; if (c.street) wS += w; else wF += w; }
    sWant = wS;
    /* Reserve ~40% of budget for streets/suburbs so freeways don't starve neighborhood roads */
    const capS = Math.min(budget * 0.4, wS);
    densS = Math.max(0.22, Math.min(1, capS * 0.95 / Math.max(1, wS)));
    densF = Math.max(0.14, Math.min(1, (budget - capS) * 0.95 / Math.max(1, wF)));
    cand.sort((a, b) => a.viewDistSq-b.viewDistSq);
    const nearR = Math.max(900, Math.min(2400, camR * 1.1));
    for (const c of active) c.near = c.viewDistSq<nearR*nearR;
    for (const c of cand) seed(c);
    for (const c of active) c.feed = !c.prev.some((p) => p.active);
    for (const c of active) {
      if(c.openEnd&&c.next.some(o=>o.c.active))c.openEnd=false;
      c.drive = c.street && !c.feed;
      const end=c.sign>0?2*(c.f.n-1):0;
      c.localEnd=Math.hypot(c.f.pts[end]-mx,c.f.pts[end+1]-mz)<nearR;
    }
    stats.active = active.size; stats.densF = densF; stats.densS = densS;
  }

  // Index the same approach vectors the street sign renderer uses as tiles arrive.
  const signed = new Map();
  let seen = 0;
  function attach(c) {
    if (c.circle||c.L < 8 || c.stops?.some(s => s.u > c.L - 13)) return;
    const st = signed.get(c.to)?.find(s => s.name === c.name && s.tx*c.t1[0]+s.tz*c.t1[1] > .8);
    if (st) (c.stops ||= []).push({...st, stop:true, u:c.L-5, owner:c});
  }
  function canLeaveStop(st, car, gap, speed) {
    if (car._sign !== st || gap > 12) {
      car._sign=st; car._done=false; car._since=null;
    }
    if (car._done) return true;
    if (gap > 3.8 || speed > .08) { car._since=null; return false; }
    car._since ??= simT;
    if (simT-car._since < 1.2 || simT < (car._retryStop||0)) return false;
    car._retryStop=simT+.2;
    const cross = grid.get(Math.floor(st.x/CELL)+','+Math.floor(st.z/CELL)) || [];
    for (const c of cross) {
      if (!c.active || c===st.owner || Math.abs(c.y0-st.owner.y0)>3) continue;
      const f=c.f;
      for(let i=0;i<f.n;i++){
        if(Math.abs(f.pts[2*i]-st.x)>3 || Math.abs(f.pts[2*i+1]-st.z)>3) continue;
        if(Math.abs(f.nx[i]*st.tx+f.nz[i]*st.tz)<.35) continue;
        const u=c.sign>0?f.cum[i]:c.L-f.cum[i];
        for(const lane of c.lanes) for(const other of lane){
          const d=u-other.u;
          if(d > -other.len/2-3 && d < other.len/2+3+other.v*2.5) return false;
        }
      }
    }
    car._done=true;
    return true;
  }
  function redGap(car,leaderGap,leaderSpeed) {
    const lines=car.c.stops;
    if (!lines) return 1e4;
    const front=car.u+car.len/2;
    while(car.sk<lines.length && lines[car.sk].u<front-.001) car.sk++;
    for(let i=car.sk;i<lines.length;i++){
      const st=lines[i], g=st.u-front;
      if(g>160) break;
      // Gap is measured bumper to bumper, including the chosen outbound lane.
      // Reserve room beyond the crossing for the entire car and its standstill gap.
      const clearance=st.stop?10:2*STOP_BACK;
      if(g<60 && leaderSpeed<3 && leaderGap<g+clearance+car.len+IDM.s0) return g;
      if(st.stop){
        if(!canLeaveStop(st,car,g,car.v)) return g;
        continue;
      }
      const state=sigState(st);
      if(state==='g') continue;
      if(state==='y' && g<car.v*.5+car.v*car.v/6.4 && g<car.v*(GREEN+AMBER-((simT+st.off+(st.axis?CYC/2:0))%CYC))) continue;
      return g;
    }
    return 1e4;
  }

  // A queue on the preferred exit must not permanently trap a driver
  // when a parallel receiving lane is empty. Recheck at the actual transfer.
  function receivingLane(car,nx){
    const pref=Math.min(car.li,nx.nl-1),first=nx.lanes[pref][0];
    if(!first||first.v>2||first.u>car.len+8||nx.nl<2||car.c.circle||nx.circle||
       car.c.L-car.u>45||car.c.t1[0]*nx.t0[0]+car.c.t1[1]*nx.t0[1]<.85)return pref;
    // A vehicle 100 m downstream should not lock an entire receiving lane.
    for(const li of [pref+1,pref-1]){
      if(li<0||li>=nx.nl||!mergeClear(car.c,car,li,true))continue;
      const lead=nx.lanes[li][0];
      if(lead&&lead.u<(lead.len+car.len)/2+Math.max(15,car.v*1.6))continue;
      if(nx.obstacles&&blockGap(nx,li,0,car.len)<30)continue;
      if(car.c.lanes[li]?.some(v=>v!==car&&car.c.L-v.u<Math.max(12,v.v*1.8)))continue;
      return li;
    }
    return pref;
  }

  function mergeClear(c,car,tl,bypass=false) {
    if(c.circle||car.rail||Math.abs(car.lat-laneOff(c,car.li))>.35)return false;
    if(!bypass&&c.stops?.some(s=>s.u>=car.u-5&&s.u-car.u<Math.max(18,car.v*2)))return false;
    if(!ego||car._px==null||Math.abs(ego.y-car._py)>3)return true;
    const dx=ego.x-car._px,dz=ego.z-car._pz;
    const side=dz*car._fx-dx*car._fz;
    if(Math.abs(side-(laneOff(c,tl)-car.lat))>2.5*kv)return true;
    const ahead=dx*car._fx+dz*car._fz;
    const speed=ahead<0?ego.v:car.v;
    return Math.abs(ahead)>car.len/2+4*kv+speed*1.35;
  }
  function tryLaneChange(c, lane, i, car, gapF, vF, bypass=false) {
    if (c.nl < 2 || (!bypass&&simT < car.cd) || car.rail || Math.abs(car.lat-laneOff(c,car.li))>.35) return false;
    const hx = car.hs && HOU();
    car.cd = simT + (hx ? 1.5 + rand() * 2 : 5 + rand() * 6);
    for (const tl of rand() < 0.5 ? [car.li + 1, car.li - 1] : [car.li - 1, car.li + 1]) {
      if (tl < 0 || tl >= c.nl || !mergeClear(c,car,tl,bypass)) continue;
      if(c.obstacles&&blockGap(c,tl,car.u-5,car.len)<Math.max(28,car.v*3))continue;
      const t = c.lanes[tl];
      let j = 0; while (j < t.length && t[j].u < car.u) j++;
      const back = j > 0 ? t[j - 1] : null, front = j < t.length ? t[j] : null;
      const gb = back ? car.u - back.u - (back.len + car.len) / 2 : 1e4;
      const gf = front ? front.u - car.u - (front.len + car.len) / 2 : 1e4;
      const fv = front ? front.v : c.v0;
      // When traffic streams past a stopped driver, ask a following
      // driver with enough braking room to open one merge gap.
      if(bypass&&back&&car.v<1){
        for(let n=j-1;n>=Math.max(0,j-6);n--){
          const candidate=t[n],space=car.u-candidate.u-(car.len+candidate.len)/2;
          if(space>200)break;
          if(space>8+candidate.v*candidate.v/5){
            candidate.mergeFor=car;candidate.mergeUntil=simT+5;break;
          }
        }
      }
      if (gb < 2+(back?.v||0)*.65+Math.max(0,(back?.v||0)-car.v)*1.2 || gf < 2+car.v*.65+Math.max(0,car.v-fv)) continue;
      if (bypass ? (gf>Math.max(12,gapF+5)&&gb>5+(back?.v||0)*1.05) : hx ? (gb > 1.5 + Math.max(0, (back ? back.v : 0) - car.v) * 0.5 && gf > 1.2 + car.v * 0.3 && (gf > gapF + 3 || fv > vF + 0.5))
        : (gb > IDM.s0 + 3 + Math.max(0, (back ? back.v : 0) - car.v) * 1.5 && gf > IDM.s0 + car.v * 0.7 && (gf > gapF + 8 || fv > vF + 1.5))) {
        lane.splice(i, 1); t.splice(j, 0, car); signal(car,car.li,tl);car.li = tl; stats.laneChanges++;
        if (car.nx && car.nx.link && tl !== 0) car.nx = pickNext(c, tl,car);
        return true;
      }
    }
    return false;
  }
  /* last-second exit dive: cut one lane right with a tiny gap, then take the ramp if it is there */
  function diveRight(c, lane, i, car) {
    const tl = car.li - 1, t = c.lanes[tl];
    if (!t || !mergeClear(c,car,tl) || c.obstacles&&blockGap(c,tl,car.u-5,car.len)<Math.max(35,car.v*3)) return false;
    let j = 0; while (j < t.length && t[j].u < car.u) j++;
    const back = j > 0 ? t[j - 1] : null, front = j < t.length ? t[j] : null;
    const gb = back ? car.u - back.u - (back.len + car.len) / 2 : 1e4;
    const gf = front ? front.u - car.u - (front.len + car.len) / 2 : 1e4;
    if (gb < 2+(back?.v||0)*.8+Math.max(0,(back?.v||0)-car.v) || gf < 2+car.v*.7+Math.max(0,car.v-(front?.v??car.v))) return false;
    lane.splice(i, 1); t.splice(j, 0, car); signal(car,car.li,tl);car.li = tl; stats.houDives = (stats.houDives || 0) + 1; stats.laneChanges++;
    car.nx = pickNext(c, tl, car); car.cd = simT + 0.8;
    return true;
  }
  function keepRight(c, lane, i, car) {
    car.cd = simT + 6 + rand() * 8;
    const tl = car.li - 1, t = c.lanes[tl];
    if (!t || !mergeClear(c,car,tl) || c.obstacles&&blockGap(c,tl,car.u-5,car.len)<Math.max(35,car.v*3)) return false;
    let j = 0; while (j < t.length && t[j].u < car.u) j++;
    const back = j > 0 ? t[j - 1] : null, front = j < t.length ? t[j] : null;
    const gb = back ? car.u - back.u - (back.len + car.len) / 2 : 1e4;
    const gf = front ? front.u - car.u - (front.len + car.len) / 2 : 1e4;
    if (gb < IDM.s0 + 6 + Math.max(0, (back ? back.v : 0) - car.v) * 2.5) return false;
    if (gf < Math.max(45, car.v * 2.8) || (front && front.v < car.v * 0.92)) return false;
    lane.splice(i, 1); t.splice(j, 0, car); signal(car,car.li,tl);car.li = tl; stats.keepRight++;
    if (car.nx && car.nx.link && tl !== 0) car.nx = pickNext(c, tl,car);
    return true;
  }
  // Some OSM side roads terminate at a vertex inside an unsplit through
  // road. Search the local grid only when an approach has no outgoing link.
  // A crossing without a shared vertex is not a junction.
  function interiorExit(c,school=false){
    if(!school)return findInterior(c,false);
    if(c.busRev!==revision){c.busRev=revision;c.busExit=findInterior(c,true)}
    return c.busExit;
  }
  function findInterior(c,school){
    if(!school&&c.exitRevision===revision)return c.interior;
    let best=null;
    const f=c.f,j=c.sign>0?f.n-1:0,x=f.pts[j*2],z=f.pts[j*2+1];
    const height=c.y0+(f.ys?.[j]||0)*kv;
    const cell=grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL));
    let score=-Infinity;
    for(const road of cell||[]){
      if((school&&(road.link||road.h==='motorway'))||!road.active||road.w===c.w||road.f.n<3||
        x<road.x0||x>road.x1||z<road.z0||z>road.z1)continue;
      const t=road.f;
      for(let i=1;i<t.n-1;i++){
        if(t.pts[2*i]!==x||t.pts[2*i+1]!==z)continue;
        if(Math.abs(height-road.y0-(t.ys?.[i]||0)*kv)>1.5)continue;
        const [dx,dz]=tangentAt(t,i,i+road.sign);
        const dot=dx*c.t1[0]+dz*c.t1[1];
        if(dot<-.35||(!c.link&&road.h==='motorway'&&c.h!=='motorway'))continue;
        const u=road.sign>0?t.cum[i]:road.L-t.cum[i];
        const rank=dot+.4*(c.t1[0]*dz-c.t1[1]*dx);
        if(road.L-u>6&&rank>score){score=rank;best={road,u}}
      }
    }
    if(!school){c.exitRevision=revision;c.interior=best}
    return best;
  }
  function insertion(lane,u,car){
    let i=0;
    while(i<lane.length&&lane[i].u<u)i++;
    const back=lane[i-1],front=lane[i];
    if(back&&u-back.u<(car.len+back.len)/2+2+back.v*1.6)return -1;
    if(front&&front.u-u<(car.len+front.len)/2+2+car.v*.7)return -1;
    return i;
  }
  // A lead vehicle can choose a different connected exit after a sustained
  // downstream queue. Signals and stop signs are still evaluated every step.
  function reconsider(car,c,li){
    if(car.v>.25||c.L-car.u>28||car.rail||car.approach){
      car.waitFrom=null;return;
    }
    car.waitFrom??=simT;
    if(simT-car.waitFrom<12||simT<(car.checkExit||0))return;
    car.checkExit=simT+2;
    for(const {c:to} of c.next){
      if((car.school&&(to.link||to.h==='motorway'))||to===car.nx||!to.active||!to.lanes||!to.next.length||
         (to.link&&!c.link&&li!==0))continue;
      const first=to.lanes[Math.min(li,to.nl-1)][0];
      if(!first||first.u>(first.len+car.len)/2+8){
        car.nx=to;car.waitFrom=null;break;
      }
    }
  }
  function handover(c, lane, car) {
    const entry=car.entry;
    const nx = entry?.road||car.nx;
    if(entry){
      const u=entry.u+Math.max(0,car.u-c.L),target=nx.active&&nx.lanes?.[0];
      const pos=target?insertion(target,u,car):-1;
      if(pos<0){car.u=c.L-.01;car.v=0;return}
      lane.pop();if(nx.street!==c.street){cnt(c,-1);cnt(nx,1)}
      car.entry=null;car.retryAt=undefined;car.waitFrom=null;
      car.c=nx;car.u=u;car.li=0;car.si=0;car.sk=0;car.lat=laneOff(nx,0);
      car.nx=pickNext(nx,0,car);target.splice(pos,0,car);return;
    }
    if (!nx || !nx.active || !nx.lanes) {
      if(c.localEnd&&c.openEnd&&!car.rail){retire(car,'retiredEnds');return}
      lane.pop();cnt(c,-1);stats.removed++;return;
    }
    const over = car.u - c.L, pref = receivingLane(car,nx);
    for (const li of [pref, pref + 1, pref - 1]) {
      if(li!==pref&&(nx.obstacles&&blockGap(nx,li,0,car.len)<25||!mergeClear(c,car,li,true)))continue;
      if (li < 0 || li >= nx.nl) continue;
      const t = nx.lanes[li], first = t[0];
      if (first && first.u - over < (first.len + car.len) / 2 + 0.8) continue;
      lane.pop();
      if (nx.street !== c.street) { cnt(c, -1); cnt(nx, 1); }
      if(li!==Math.min(car.li,nx.nl-1))signal(car,Math.min(car.li,nx.nl-1),li);
      car.retryAt=undefined; car.waitFrom=null; car.c = nx; car.li = li; car.u = over; car.si = 0; car.sk = 0; car.nx = pickNext(nx, li, car);
      t.unshift(car);
      return;
    }
    car.u = c.L - 0.01; car.v = 0; stats.waits++;
  }

  /* the player's tour car: traffic in the same lane brakes for it instead of driving through it */
  let ego = null;
  function setEgo(x, z, v, y) { ego = x == null ? null : { x, z, y, v: v || 0 }; }
  function egoGap(car) {
    if (!ego || car._px == null || Math.abs(ego.y-car._py)>3) return 1e4;
    const dx = ego.x - car._px, dz = ego.z - car._pz;
    if (dx * dx + dz * dz > 3600) return 1e4;
    const fwd = dx * car._fx + dz * car._fz, lat = Math.abs(dx * car._fz - dz * car._fx);
    return fwd > 0 && lat < 2.4 * kv ? Math.max(0.1, fwd - car.len * 0.5 - 2.6 * kv) : 1e4;
  }
  // A missing successor used to hold a car forever with the whole queue behind it.
  // Wait for streaming first. A road with no valid continuation then acts as
  // a traffic sink, just like an edge of the active map. Never move the player.
  function retire(car,reason){
    const c=car.c,lane=c.lanes?.[car.li],i=lane?.indexOf(car)??-1;
    if(i<0||car.rail)return false;
    lane.splice(i,1);car._dead=true;cnt(c,-1);
    stats.removed++;stats.recovered++;stats[reason]++;stats.cars=total;
    return true;
  }
  function protectedWait(car){
    const c=car.c;
    if(car.rail||car.entry||car.mergeFor||car.joinHold||c.circle||car.nx?.circle)return true;
    if(c.obstacles&&blockGap(c,car.li,car.u,car.len)<40)return true;
    if(c.stops?.some(st=>st.u>=car.u-car.len/2&&st.u-car.u<38))return true;
    return false;
  }

  // Follow the actual dependency across road pieces. Only clear an immobile
  // simulation vehicle at a broken link or in a circular wait. A moving queue,
  // a legitimate control, a real closure or the tour car terminates the search.
  function recoverQueue(first){
    const seen=new Set();
    let car=first;
    while(car&&seen.size<256){
      const c=car.c;
      if(!c?.active||car._dead||car.v>.35||!(car.stopTime>=12)||protectedWait(car))return false;
      if(seen.has(car))return retire(car,'clearedLocks');
      seen.add(car);
      const lane=c.lanes?.[car.li],i=lane?.indexOf(car)??-1;
      if(i<0||egoGap(car)<12)return false;
      let next=lane[i+1];
      // A distant car on the same long segment cannot be holding this one.
      if(next&&next.u-car.u>(car.len+next.len)*.5+25)next=null;
      if(!next&&c.L-car.u<Math.max(50,c.hw+car.len+10)&&car.nx?.active){
        const to=car.nx;
        next=to.lanes?.[receivingLane(car,to)]?.[0];
        if(next&&next.u>Math.max(30,car.len+c.hw+next.len))next=null;
      }
      if(!next){
        if(car.approach||car.stopTime<24)return false;
        // No physical leader or road control explains this stopped vehicle.
        return retire(car,'clearedLocks');
      }
      car=next;
    }
    return false;
  }
  // Give a waiting side road a usable gap without forcing a through
  // driver to brake hard. A permit expires even if the join disappears.
  function requestGap(car,join){
    if(!join||car.stopTime<9||car.approach||join.road.circle||simT<(car.askAgain||0))return;
    car.askAgain=simT+2;
    const lane=join.road.lanes[0];
    for(let i=lane.length-1;i>=0;i--){
      const other=lane[i];
      const space=join.u-other.u-(other.len+car.len)/2;
      if(space<10+other.v*other.v/5)continue;
      if(space>160||other.approach||other.joinHold)return;
      other.joinHold={from:car,road:join.road,u:join.u,until:simT+7};
      return;
    }
  }
  function simulate(dt) {
    const hd=HOU();
    step++;
    for (const c of active) {
      if (simT > c.congT) { refreshCong(c); c.congT = simT + 3 + rand() * 2; }
      const lanes = c.lanes;
      for (let li = 0; li < lanes.length; li++) {
        const lane = lanes[li];
        for (let i = lane.length - 1; i >= 0; i--) {
          const car = lane[i];
          if (!car || car._st === step) continue;
          car._st = step;
          if (hd && !car.school && car.hs === undefined) houStyle(car, rand);
          const hx = hd && car.hs && !car.school;
          const lead=i===lane.length-1;
          if(lead && !car.nx?.active && c.L-car.u<100 && (car.retryAt!==revision||car.retryLane!==li)){
            car.retryAt=revision;car.retryLane=li;
            car.nx=pickNext(c,li,car,true);
          }
          if(lead){
            car.entry=(!car.nx?.active&&c.localEnd&&c.L-car.u<100&&!car.rail)?interiorExit(c,!!car.school):null;
            if(car.nx?.active)reconsider(car,c,li);
          }else car.entry=null;
          // Keep circulating when the selected exit backs up instead of blocking the ring.
          if(lead&&c.circle&&car.nx?.active&&!car.nx.circle&&c.L-car.u<22){
            const lanes=car.nx.lanes;
            if(lanes?.every(l=>l.length&&l[0].u<(l[0].len+car.len)/2+3&&l[0].v<1)){
              const arc=c.next.find(o=>o.c.active&&o.c.circle);
              if(arc)car.nx=arc.c;
            }
          }
          // Keep the leader gap across map seams without two arrays per vehicle.
          let front=lane[i+1],seam=0;
          if(!front&&car.nx?.active&&car.nx.lanes){
            front=car.nx.lanes[receivingLane(car,car.nx)][0];
            seam=c.L;
          }
          let gap=front?seam-car.u+front.u-(front.len+car.len)/2:1e4;
          let lv=front?front.v:car.v;
          const signalGap=redGap(car,gap,lv);
          car.approach=signalGap<55;
          if(signalGap<gap){gap=signalGap;lv=0}
          const hold=car.joinHold;
          if(hold){
            if(hold.until<simT||hold.from._dead||hold.from.entry?.road!==c||li!==0)car.joinHold=null;
            else{
              const distance=hold.u-car.u-(car.len+hold.from.len)/2-5;
              if(distance>0&&distance<gap){gap=distance;lv=0;car.approach=true}
            }
          }
          const yielding=car.mergeFor;
          if(yielding){
            if(simT>=car.mergeUntil||yielding.c!==c||yielding.li===li||yielding.u<car.u||yielding.v>2)car.mergeFor=null;
            else{
              const hold=yielding.u-car.u-(car.len+yielding.len)/2-7;
              if(hold<gap){gap=Math.max(.5,hold);lv=0;car.approach=true}
            }
          }
          const obstacle=c.obstacles?blockGap(c,li,car.u,car.len):Infinity;
          const ahead=lane[i+1];
          if(lead&&car.nx?.obstacles&&car.nx.nl===1&&c.L-car.u<100){
            const alt=pickNext(c,li,car,true);
            if(alt&&!alt.obstacles)car.nx=alt;
          }
          if(car.v<.35)car.stopTime=(car.stopTime||0)+dt;else car.stopTime=0;
          let stalled=ahead&&gap<45&&stalledQueue(lane,i+1);
          // Look through a short queue only when its head is an isolated
          // obstruction. Let drivers behind it merge before reaching the tail.
          if(!stalled&&c.nl>1&&ahead&&ahead.v<1&&gap<24&&!car.approach){
            for(let h=i+2;h<lane.length&&h<=i+8;h++){
              const v=lane[h];
              if(v.v>1||v.approach||v.u-car.u>70)break;
              if(v.stopTime>5&&isolated(v,lane,h)){stalled=true;break}
            }
          }
          const blocked=obstacle<=gap&&obstacle<Math.max(48,car.v*5);
          if(obstacle<gap){gap=obstacle;lv=0}
          if(!c.circle&&c.nl>1&&!car.approach&&(blocked||stalled&&gap<38)&&
             c.L-car.u>10&&simT>=(car.nextBypass||0)){
            car.nextBypass=simT+.55;
            if(tryLaneChange(c,lane,i,car,gap,lv,true))continue;
          }
          if(lead&&c.localEnd&&!car.nx?.active&&!car.entry&&!car.rail&&
             c.L-car.u<car.len+Math.max(4,c.hw)+6&&!car.approach&&
             obstacle>35&&egoGap(car)>14&&car.v<.35){
            car.noExitSince??=simT;
            if(simT-car.noExitSince>=12){
              // A newly loaded legal exit always wins over retiring the car.
              const exit=pickNext(c,li,car,true);
              if(exit){car.nx=exit;car.noExitSince=null}
              else if(!interiorExit(c,!!car.school)){
                // Release the backlog at the actual end of the rendered road.
                // Successors loaded later still take priority over this fallback.
                if(!car.school&&!c.circle&&!c.next.some(o=>o.c.active))c.openEnd=true;
                else {retire(car,'retiredEnds');continue;}
              }
            }
          }else car.noExitSince=null;
          if(lead && c.localEnd && !car.nx?.active){
            const join=car.entry;
            if(join?insertion(join.road.lanes[0],join.u,car)<0:!c.openEnd){
              if(join)requestGap(car,join);
              // Stop the front bumper before the cross street, including long buses.
              const setback=car.len*.5+(join?.road.hw??Math.max(4,c.hw))+1;
              gap=Math.min(gap,Math.max(0,c.L-car.u-setback));lv=0;
            }
          }
          if(lead&&car.nx?.active&&!c.circle&&!car.nx.circle&&c.L-car.u<50){
            const to=car.nx;
            const front=to.lanes[receivingLane(car,to)][0];
            if(front&&front.v<1&&front.u-front.len/2<car.len+c.hw+IDM.s0){
              const stop=Math.max(0,c.L-car.u-car.len/2-to.hw-1);
              if(stop<gap){gap=stop;lv=0}
            }
          }
          const entry=!c.circle&&car.nx?.circle&&c.L-car.u<45;
          if(entry&&lead&&(circulatingTraffic(car.nx)||circleFull(car.nx))){
            const wait=Math.max(0,c.L-car.u-car.len*.5-car.nx.hw-1);
            if(wait<gap){gap=wait;lv=0;car.approach=true}
          }
          if (ego) { const eg = egoGap(car); if (eg < gap) { gap = eg; lv = ego.v; } }
          const v0 = entry?Math.min(c.v0,6+.18*(c.L-car.u)):car.entry&&c.L-car.u<25?Math.min(5,c.v0):Math.max(0.5, Math.min(c.ff*MPH,c.v0*(hx?car.hAg:car.aggr)));
          if (!c.circle && !car.approach && hx && !c.street && c.next.some(o=>o.c.link) && car.li > 0 && car._dv !== c && c.L - car.u < 160 && c.L - car.u > 25 && simT > car.cd) {
            car._dv = c; if (rand() < 0.35 && diveRight(c, lane, i, car)) continue;
          }
          if (!c.circle && !car.approach && gap < (hx ? 70 : 58) && car.v < v0 * (hx ? 0.93 : 0.8) && !(c.stops && car.v < 3) && c.L - car.u > 25 && tryLaneChange(c, lane, i, car, gap, lv)) continue;
          /* Texas "left lane for passing only": with open road ahead, freeway drivers drift back to the right */
          if (car.li > 0 && !c.street && !c.circle && !car.approach && gap > 80 && c.L - car.u > 60 && simT > car.cd && rand() < dt * 0.12 && keepRight(c, lane, i, car)) continue;
          let acc=follow(car.v,v0,gap,lv,hx?car.hT:IDM.T,hx?1.1:IDM.s0,IDM.a,car.approach?1:0);
          if(acc===undefined){
            const ss = (hx ? 1.1 : IDM.s0) + Math.max(0, car.v * (hx ? car.hT : IDM.T) + car.v * (car.v - lv) / (2 * Math.sqrt(IDM.a * IDM.b)));
            const g = Math.max(0.1, gap);
            acc = IDM.a * (1 - Math.pow(car.v / v0, 4) - (ss / g) * (ss / g));
            if(car.approach && lv===0 && car.v>1) acc=Math.min(acc,-car.v*car.v/(2*Math.max(.5,g-IDM.s0)));
            if (acc < -9) acc = -9;
          }
          car.v = Math.max(0, car.v + acc * dt);
          let nu = car.u + car.v * dt;
          const limit=car.u+Math.max(0,gap-.45);
          if(nu>limit){nu=limit;car.v=Math.min(car.v,lv);}
          if (i + 1 < lane.length) {
            const ld = lane[i + 1], lim = ld.u - (ld.len + car.len) / 2 - 0.3;
            if (nu > lim) { nu = Math.max(0,lim); car.v = Math.min(car.v, ld.v); }
          }
          car.u = nu;
          car.brake = acc < -0.6 || car.v < 0.5;
          if (car.u >= c.L && i === lane.length - 1) handover(c, lane, car);
          else if (car.u >= c.L) car.u = c.L - 0.01;
        }
      }
      /* entries: open road ends feed at flow rate; streets also gain cars from driveways/parking */
      if (!c.circle && (c.feed || c.drive) && capOf(c)) {
        c.acc += dt * c.nl * (c.v0 / c.sp) * dOf(c) * (c.feed ? 1 : 0.18);
        if (c.acc >= 1) {
          c.acc -= 1;
          const li = (rand() * c.nl) | 0, lane = c.lanes[li], first = lane[0];
          if(c.localEnd&&!c.next.some(o=>o.c.active)&&!interiorExit(c)&&
             (c.openEnd&&!c.stops?.length||lane.length>=(c.street?1:Math.max(1,Math.ceil(c.L/24)))))continue;
          // Suppress additional inflow into a standing queue until it moves.
          if(first&&first.stopTime>4)continue;
          if (!first || first.u > Math.max(first.len + IDM.s0 + 4, c.sp * 0.5)) {
            const fresh=makeCar(c,li,0,c.v0*.9);
            if(first && first.u<(first.len+fresh.len)/2+IDM.s0){cnt(c,-1);stats.spawned--;}
            else lane.unshift(fresh);
          }
        }
      }
    }
  }

  function place(car, dt) {
    const c = car.c, f = car.c.f, n = f.n;
    const s = c.sign > 0 ? car.u : c.L - car.u;
    let i = Math.min(Math.max(0, car.si), n - 2);
    while (i < n - 2 && f.cum[i + 1] < s) i++;
    while (i > 0 && f.cum[i] > s) i--;
    car.si = i;
    const seg = f.cum[i + 1] - f.cum[i], t = seg > 0 ? Math.min(1, Math.max(0, (s - f.cum[i]) / seg)) : 0;
    const ax = f.pts[2 * i], az = f.pts[2 * i + 1], bx = f.pts[2 * i + 2], bz = f.pts[2 * i + 3];
    const left=f.m[i]*(1-t)*(f.laneScale?.[i]??1),right=f.m[i+1]*t*(f.laneScale?.[i+1]??1);
    const nxm=f.nx[i]*left+f.nx[i+1]*right,nzm=f.nz[i]*left+f.nz[i+1]*right;
    /* lane changes: rate-limited lateral move (~1.2 m/s, eased at both ends) so a car takes 3–4 s to cross a lane
       like a real driver, and the body yaws toward the new lane instead of sliding sideways */
    let tl = laneOff(c, car.li);
    // Begin steering on approach, before reaching a queue at the road seam.
    if(car.nx?.active && car.nx.lanes && c.L-car.u<45 && c.lanes[car.li].at(-1)===car){
      const target=receivingLane(car,car.nx);
      if(target!==Math.min(car.li,car.nx.nl-1)){
        const shift=laneOff(car.nx,target)-tl;
        if(c.nl===1)tl+=Math.sign(shift)*Math.min(Math.abs(shift),Math.max(0,c.hw-1.4-Math.abs(tl)));
      }
    }
    const dl = tl - car.lat, adl = Math.abs(dl);
    if(car.turnSide&&adl<.08)car.turnSide=0;
    let stepL = 0;
    if (adl > 0.004) {
      const ramp = Math.min(1, (car._lcR = Math.min(1, (car._lcR || 0) + dt * 1.6)));
      stepL = Math.sign(dl) * Math.min(adl, dt * Math.min(1.25 * ramp + 0.05, adl * 1.8 + 0.12));
      car.lat += stepL;
    } else { car.lat = tl; car._lcR = 0; }
    const latV = dt > 0 ? stepL / dt : 0;
    const off = car.lat * c.sign;
    car._px = X(ax + (bx - ax) * t + nxm * off);
    car._pz = X(az + (bz - az) * t + nzm * off);
    const ys = f.ys;
    car._py = c.y0 + (ys ? (ys[i] * (1 - t) + ys[i + 1] * t) * kv : 0) + 0.03 * kv;
    let fx = (bx - ax) * c.sign, fz = (bz - az) * c.sign;
    const fl = Math.sqrt(fx*fx+fz*fz) || 1; fx /= fl; fz /= fl;
    if (latV && car.v > 1) { const nn = Math.sqrt(nxm*nxm+nzm*nzm) || 1, k2 = latV * c.sign / car.v; fx += nxm / nn * k2; fz += nzm / nn * k2; }
    const hd = Math.atan2(fx, fz);
    if (car._hd == null) car._hd = hd;
    else { let d = hd - car._hd; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; car._hd += d * Math.min(1, dt * 9); }
    car._fx = Math.sin(car._hd); car._fz = Math.cos(car._hd);
    car._sc = 1;
  }

  let nextSweep=0;
  function tick(dt, camX, camZ, camR) {
    while(seen<stopSigns.length){
      const st=stopSigns[seen++], key=nodeKey(st.x,st.z);
      push(signed,key,st);
      for(const c of byTo.get(key)||[]) attach(c);
    }
    if (simT - lastAct > 0.5 || lastAct < 0) { lastAct = simT; activate(camX, camZ, camR); }
    /* Slightly coarser substeps under load — still stable IDM, fewer CPU passes */
    const stepMs = total > 1800 ? 0.07 : 0.055;
    const n = Math.max(1, Math.ceil(dt / stepMs)), h = dt / n;
    for (let j = 0; j < n; j++) { simT+=h; simulate(h); }
    // Only inspect long-stationary lane heads, outside the iteration over
    // moving vehicles. A single release is enough to break a dependency cycle.
    if(simT>=nextSweep){
      nextSweep=simT+2;
      sweep:for(const c of active)for(const lane of c.lanes){
        const head=lane.at(-1);
        if(head?.stopTime>42&&recoverQueue(head))break sweep;
      }
    }
    stats.cars = total;
  }
  function forEach(cb, dt = 0.016, opts) {
    const cx = opts && opts.cx, cz = opts && opts.cz, r2 = opts && opts.r2;
    const cull = r2 != null && cx != null && cz != null;
    /* Carriageway bbox is in road metres; camera is world — match activate() */
    const mx = cull ? (cx - offset) / k + offset : 0;
    const mz = cull ? (cz - offset) / k + offset : 0;
    const rr2 = cull ? r2 / (k * k) : 0;
    for (const c of active) {
      if (cull) {
        const dx = Math.max(c.x0 - mx, 0, mx - c.x1), dz = Math.max(c.z0 - mz, 0, mz - c.z1);
        if (dx * dx + dz * dz > rr2) continue;
      }
      for (const lane of c.lanes) for (const car of lane) {
        place(car, dt);
        if (cull) {
          const dx = car._px - cx, dz = car._pz - cz;
          if (dx * dx + dz * dz > r2) continue;
        }
        cb(car);
      }
    }
  }
  /* what the simulated cars are actually doing near (x,z): speed as a share of free-flow */
  function speedNear(x, z, r, heading, height, details=false) {
    let road=null;
    const fx=Math.sin(heading),fz=Math.cos(heading);
    let n = 0, sum = 0;
    const r2 = r * r;
    for (const c of probesInRange(x,z,r)) {
      const ff = c.ff * MPH;
      let count=0,speed=0,probe;
      for (const lane of c.lanes) for (const car of lane) {
        if (car._px == null) continue;
        if(heading!=null&&(car._fx*fx+car._fz*fz<.8||Math.abs(car._py-height)>3))continue;
        const dx = car._px - x, dz = car._pz - z;
        if (dx * dx + dz * dz > r2) continue;
        if(details){count++;speed+=car.v;probe=car;}
        n++; sum += Math.min(1.2, car.v / ff);
      }
      if(count>=3 && (c.name||c.ref)){
        const ratio=speed/(count*ff);
        if(ratio<=.58 && (!road||ratio<road.ratio)){
          road={name:[...new Set([c.ref,c.name].filter(Boolean))].join(' · '),ratio,mph:speed/(count*MPH),
            x:probe._px,z:probe._pz,fx:probe._fx,fz:probe._fz};
        }
      }
    }
    if(details)return {road,n,ratio:n?sum/n:1};
    return { n, ratio: n ? sum / n : 1 };
  }
  /** stop lines of simulated carriageways near (x,z) in world units: cb(x, y, z, inX, inZ, travelX, travelZ, state, halfWidth) */
  function signalsNear(x, z, r, cb, includeStops=false) {
    const r2 = r * r;
    for (const c of signalsInRange(x,z,r)) {
      if (!c.stops) continue;
      const f = c.f, n = f.n;
      for (const st of c.stops) {
        if(st.stop && !includeStops) continue;
        const wx = X(st.x), wz = X(st.z);
        if ((wx - x) ** 2 + (wz - z) ** 2 > r2) continue;
        const s = c.sign > 0 ? st.u : c.L - st.u;
        let i = 0; while (i < n - 2 && f.cum[i + 1] < s) i++;
        const seg = f.cum[i + 1] - f.cum[i], t = seg > 0 ? Math.min(1, Math.max(0, (s - f.cum[i]) / seg)) : 0;
        const ax = f.pts[2 * i], az = f.pts[2 * i + 1], bx = f.pts[2 * i + 2], bz = f.pts[2 * i + 3];
        // Use the actual approach segment, not the averaged normal at a bend.
        const tl = Math.hypot(bx - ax, bz - az) || 1;
        const off = (c.hw + 0.4) * c.sign, nxv = (az-bz)/tl, nzv = (bx-ax)/tl;
        const px = X(ax + (bx - ax) * t + nxv * off), pz = X(az + (bz - az) * t + nzv * off);
        const py = c.y0 + (f.ys ? (f.ys[i] * (1 - t) + f.ys[i + 1] * t) * kv : 0);
        cb(px, py, pz, -nxv * c.sign, -nzv * c.sign, (bx - ax) * c.sign / tl, (bz - az) * c.sign / tl, st.stop?'stop':sigState(st), c.hw * k, st, oneWay(c.w.r.o));
      }
    }
  }
  addWays(net);
  function streetsNear(x,z,r){
    const list=[];
    for(let gx=Math.floor((x-r)/CELL);gx<=Math.floor((x+r)/CELL);gx++)
      for(let gz=Math.floor((z-r)/CELL);gz<=Math.floor((z+r)/CELL);gz++)
        for(const c of grid.get(gx+','+gz)||[])
          if(c.sign===1&&c.x0<=x+r&&c.x1>=x-r&&c.z0<=z+r&&c.z1>=z-r)list.push(c);
    return list;
  }
  return { streetsNear,routeGraph:byFrom,get roadRevision(){return topology},recoverQueue, setBlocks, removeSchoolBuses, tick, nearby, forEach, stats, carriageways: C, active, speedNear, addTile, removeTile, setSignals, signalsNear, canLeaveStop, setEgo };
}
