import {routeSolver} from '../engine/runtime.js';
import {nearbyStarts,trimStart} from './departure.js';
/**
 * Shared OSM carriageway routing for Tour + Route Planner.
 * Shortest-time Dijkstra over node keys (from→to), not the angle-gated sim `next` links.
 */
const MPH = 0.44704;

function cwScore(c, d) {
  let s = d;
  if (c.link || /_link$/.test(c.h || '')) s += 900;
  else if (c.h === 'motorway' || c.h === 'trunk') s -= 80;
  else if (c.h === 'primary') s -= 40;
  else if (c.street) s += 120;
  return s;
}

export function nearestCw(C, x, z, maxD, preferMajor) {
  let best = null, bd = maxD, bs = Infinity;
  for (const c of C) {
    if (x < c.x0 - bd || x > c.x1 + bd || z < c.z0 - bd || z > c.z1 + bd) continue;
    if (preferMajor && c.street) continue;
    const f = c.f;
    for (let i = 0; i < f.n; i++) {
      const d = Math.hypot(f.pts[2 * i] - x, f.pts[2 * i + 1] - z);
      if (d > bd && d > maxD) continue;
      const sc = cwScore(c, d);
      if (sc < bs) { bs = sc; bd = Math.max(d, 40); best = { c, i }; }
    }
  }
  return best;
}

export function nearestCwList(C, x, z, maxD, n, preferMajor) {
  const hits = [];
  for (const c of C) {
    if (x < c.x0 - maxD || x > c.x1 + maxD || z < c.z0 - maxD || z > c.z1 + maxD) continue;
    if (preferMajor && c.street) continue;
    const f = c.f;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < f.n; i++) {
      const d = Math.hypot(f.pts[2 * i] - x, f.pts[2 * i + 1] - z);
      if (d < bd) { bd = d; bi = i; }
    }
    if (bd <= maxD) hits.push({ c, i: bi, sc: cwScore(c, bd), d: bd });
  }
  hits.sort((a, b) => a.sc - b.sc);
  const out = [], seen = new Set();
  for (const h of hits) {
    if (seen.has(h.c)) continue;
    seen.add(h.c);
    out.push(h);
    if (out.length >= n) break;
  }
  return out;
}

export function routeIndex(C) {
  const byFrom = new Map();
  for (const c of C) {
    let l = byFrom.get(c.from);
    if (!l) byFrom.set(c.from, (l = []));
    l.push(c);
  }
  return byFrom;
}

/** Travel-time cost (seconds) for one carriageway — optional traffic / avoid penalties. */
export function edgeCost(e, opts = {}) {
  if (opts.ban && opts.ban.has(e)) return 1e12;
  if(opts.trafficAware&&e.obstacles?.length&&new Set(e.obstacles.map(b=>b.lane)).size>=e.nl)return 1e12;
  let mph = Math.max(8, e.ff || 35);
  const cong = Number.isFinite(e.cong) ? e.cong : 0;
  if (opts.trafficAware) {
    /* Prefer clearer roads: heavy cong multiplies travel time */
    mph *= Math.max(0.12, 1 - 0.88 * cong);
    if (e.v0 > 0) mph = Math.min(mph, (e.v0 / MPH) * 1.05);
  }
  if(opts.shared?.has(e))mph*=.68;
  if (opts.avoid && opts.avoid.has(e)) mph *= 0.07; /* route around jammed segments */
  return e.L / Math.max(2.5, mph * MPH);
}

export function dijkstra(a, b, byFrom, opts = {}) {
  const dist = new Map([[a.c, 0]]), prev = new Map(), heap = [[0, a.c]];
  const pushH = (e) => {
    heap.push(e);
    let i = heap.length - 1;
    while (i) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const popH = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const goals = b instanceof Set ? b : new Set([b.c]);
  let it = 0, hit = null;
  while (heap.length && it++ < 900000) {
    const [d, c] = popH();
    if (goals.has(c)) { hit = c; break; }
    if (d > dist.get(c)) continue;
    const nbrs = byFrom ? (byFrom.get(c.to) || []) : null;
    if (nbrs) {
      for (const e of nbrs) {
        if (e === c) continue;
        const nd = d + edgeCost(e, opts);
        if (nd >= 1e11) continue;
        if (nd < (dist.has(e) ? dist.get(e) : Infinity)) {
          dist.set(e, nd);
          prev.set(e, c);
          pushH([nd, e]);
        }
      }
    } else {
      for (const nx of c.next) {
        const e = nx.c, nd = d + edgeCost(e, opts);
        if (nd >= 1e11) continue;
        if (nd < (dist.has(e) ? dist.get(e) : Infinity)) {
          dist.set(e, nd);
          prev.set(e, c);
          pushH([nd, e]);
        }
      }
    }
  }
  if (!hit) return null;
  const seq = [];
  for (let c = hit; c; c = prev.get(c)) {
    seq.push(c);
    if (c === a.c) break;
  }
  return seq[seq.length - 1] === a.c ? seq.reverse() : null;
}

export function buildPath(seq, a, b) {
  const P = [];
  seq.forEach((c, k) => {
    const f = c.f, n = f.n, li = Math.max(0, c.nl - 1);
    const off = (c.hw - 0.6 - (li + 0.5) * c.laneW) * c.sign;
    const idx = [];
    for (let j = 0; j < n; j++) idx.push(c.sign > 0 ? j : n - 1 - j);
    let from = 0, to = n - 1;
    if (k === 0) from = Math.max(0, idx.indexOf(a.i));
    if (k === seq.length - 1) to = Math.min(n-1,Math.max(from + 1, idx.indexOf(b.i)));
    for (let q = from; q <= to; q++) {
      const i = idx[q],scale=f.laneScale?.[i]??1;
      P.push({
        x: f.pts[2 * i] + f.nx[i] * f.m[i] * off * scale,
        z: f.pts[2 * i + 1] + f.nz[i] * f.m[i] * off * scale,
        y: c.y0 + (f.ys ? f.ys[i] : 0) + 0.02,
        circle:c.circle,ff: c.ff,
        measuredAt:c.measuredAt,measuredMph:c.measuredMph,modeledMph:c.active&&c.v0>0?c.v0/MPH:null,
        ref: c.ref || '',
        name: c.name || '',
        h: c.h || '',
        nodeX:f.pts[2*i], nodeZ:f.pts[2*i+1],
        ln: c.nl || 1, lw: (c.laneW || 3.5)*scale,
        lx: f.nx[i] * f.m[i] * c.sign, lz: f.nz[i] * f.m[i] * c.sign,
      });
    }
  });
  trimStart(P,a);
  // Keep both sides of a junction, but never sample a zero-length heading.
  for(let i=P.length-1;i>0;i--){
    if(Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z)<.05)P.splice(i-1,1);
  }
  let s = 0;
  P.forEach((p, i) => {
    if (i) s += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z);
    p.s = s;
  });
  return P.length > 1 ? P : null;
}

/**
 * @returns {{ path, seq, a, b } | null}
 */
export function findRouteDetailed(T, ox, oz, dx, dz, opts = {}) {
  const C = T.carriageways;
  if (!C || !C.length) return null;
  const byFrom = T.routeGraph||routeIndex(C);
  const starts = opts.local ? nearbyStarts(C,ox,oz,opts.recover?310:150) : nearestCwList(C, ox, oz, 22000, 14, true);
  if (!starts.length && !opts.local) {
    const a = nearestCw(C, ox, oz, 32000, false);
    if (a) starts.push(a);
  }
  /* opts.local: finish on a street/arterial next to the place (never stop on a freeway mainline or ramp) */
  let ends = opts.local ? nearestCwList(C, dx, dz, 900, 40, false).filter((e) => !e.c.link && !/^(motorway|trunk)/.test(e.c.h || '')).sort((p, q) => p.d - q.d) : [];
  /* park on the street closest to the place: only curbs within ~120 m of the nearest one count as the destination */
  if (ends.length) ends = ends.filter((e) => e.d <= ends[0].d + (opts.recover?150:120)).slice(0, opts.recover?36:12);
  if(opts.recover&&!ends.length)return null;
  if (!ends.length) ends = nearestCwList(C, dx, dz, 22000, 16, true);
  if (!ends.length) {
    const b = nearestCw(C, dx, dz, 36000, false);
    if (b) ends.push(b);
  }
  if (!starts.length || !ends.length) return null;
  const goalSet = new Set(ends.map((e) => e.c));
  const endByCw = new Map(ends.map((e) => [e.c, e]));
  const tryBuild = (seq, a) => {
    if (!seq) return null;
    const last = seq[seq.length - 1];
    const b = endByCw.get(last) || { c: last, i: Math.floor(last.f.n / 2) };
    const path = buildPath(seq, a, b);
    if(path&&opts.acceptStart&&!opts.acceptStart(path[0]))return null;
    return path ? { path, seq, a, b } : null;
  };
  const solve=routeSolver(byFrom,e=>edgeCost(e,opts),T.roadRevision);
  function search(a,goals){
    const path=solve?.(a,goals);
    return path===undefined?dijkstra(a,goals,byFrom,opts):path;
  }
  for (const a of starts) {
    if(opts.ban?.has(a.c))continue;
    const hit = tryBuild(search(a, goalSet), a);
    if (hit) return hit;
  }
  if(opts.recover)return null;
  const hub = nearestCwList(C, 60, 60, 14000, 8, true);
  if (hub.length) {
    for (const a of starts) {
      const toHub = search(a, new Set(hub.map((h) => h.c)));
      if (!toHub) continue;
      const hCw = toHub[toHub.length - 1];
      const hSnap = hub.find((h) => h.c === hCw) || { c: hCw, i: Math.floor(hCw.f.n / 2) };
      const fromHub = search(hSnap, goalSet);
      if (!fromHub) continue;
      const hit = tryBuild(toHub.concat(fromHub.slice(1)), a);
      if (hit) return hit;
    }
  }
  return null;
}

/** Path only — used by tour + simple callers */
export function findRoute(T, ox, oz, dx, dz, opts) {
  const r = findRouteDetailed(T, ox, oz, dx, dz, opts);
  return r ? r.path : null;
}

/** Carriageways on a route that are jammed (cong / slow vs free-flow). */
export function jammedOnSeq(seq, minCong = 0.48) {
  const out = [];
  for (const c of seq || []) {
    const cong = Number.isFinite(c.cong) ? c.cong : 0;
    const slow = c.v0 > 0 && c.ff > 0 && c.v0 < c.ff * MPH * 0.55;
    if (cong >= minCong || slow) out.push(c);
  }
  return out;
}

/**
 * Primary route (traffic-aware) + alternate that avoids jammed segments when possible.
 * @returns {{ primary, alt, jammed, jamRefs:string[] } | null}
 */
export function planRoutesWithAlt(T, ox, oz, dx, dz) {
  const primary = findRouteDetailed(T, ox, oz, dx, dz, { trafficAware: true, local: true });
  if (!primary) {
    const bare = findRouteDetailed(T, ox, oz, dx, dz, { local: true });
    if (!bare) return null;
    return { primary: bare, alt: null, jammed: [], jamRefs: [] };
  }
  // Compare the same snapped endpoints. Penalizing shared roads also
  // finds useful alternatives when congestion is below the jam threshold.
  const shared=new Set(primary.seq.slice(1,-1));
  const avoid=new Set(jammedOnSeq(primary.seq));
  let alt=null;
  if(shared.size&&primary.a&&primary.b){
    const graph=T.routeGraph||routeIndex(T.carriageways),opts={trafficAware:true,shared,avoid};
    const fast=routeSolver(graph,e=>edgeCost(e,opts),T.roadRevision);
    const answer=fast?.(primary.a,new Set([primary.b.c]));
    const seq=answer===undefined?dijkstra(primary.a,primary.b,graph,opts):answer;
    if(seq&&seq.some(e=>!primary.seq.includes(e))){
      const path=buildPath(seq,primary.a,primary.b);
      if(path&&path.at(-1).s<=primary.path.at(-1).s*1.65)alt={path,seq,a:primary.a,b:primary.b};
    }
  }
  const first=alt&&estimateRouteEta(alt.path,T).minutes<estimateRouteEta(primary.path,T).minutes?alt:primary;
  const jammed=jammedOnSeq(first.seq);
  return {primary:first,alt:first===primary?alt:primary,jammed,jamRefs:[...new Set(jammed.map(c=>c.ref||c.name).filter(Boolean))].slice(0,5)};
}
const houClock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hourCycle:'h23',hour:'2-digit',minute:'2-digit',weekday:'short'});
let clockMinute,clockFactor;
export function houDriveFactor(date=new Date()){
  const minute=Math.floor(+date/60000);
  if(clockMinute!==minute){
    const parts=Object.fromEntries(houClock.formatToParts(date).map(p=>[p.type,p.value]));
    clockFactor=trafficFactor(+parts.hour+parts.minute/60,['Sat','Sun'].includes(parts.weekday));
    clockMinute=minute;
  }
  return clockFactor;
}
function trafficFactor(h,weekend){
  if (h >= 7 && h < 9) return weekend ? 0.72 : 0.48;
  if (h >= 16 && h < 19) return weekend ? 0.70 : 0.45;
  if (h >= 6 && h < 7) return 0.62;
  if (h >= 9 && h < 10) return 0.68;
  if (h >= 15 && h < 16) return 0.58;
  if (h >= 19 && h < 20.5) return 0.65;
  if (h >= 0 && h < 5) return 0.95;
  return 0.78;
}

/**
 * ETA along a findRoute path. Uses time-of-day factor + optional traffic.speedNear probes.
 * @returns {{ miles:number, minutes:number, freeMin:number, delayMin:number, refs:string[] }}
 */
export function estimateRouteEta(path, traffic, date = new Date()) {
  if (!path || path.length < 2) {
    return { miles: 0, minutes: 0, freeMin: 0, delayMin: 0, refs: [] };
  }
  const factor = houDriveFactor(date);
  let freeSec = 0, liveSec = 0;
  const refs = [];
  let lastRef = '', lastProbe = -1e9,ratio=null,measured=0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const ds = b.s - a.s;
    if (ds <= 0) continue;
    const ff = Math.max(5, a.ff || 45);
    freeSec += ds / (ff * MPH);
    let mph = Math.min(ff*factor,a.modeledMph||Infinity);
    const fresh=a.measuredMph>0&&+date>=a.measuredAt-120000&&+date-a.measuredAt<210000;
    if (traffic && traffic.speedNear && b.s - lastProbe > 350) {
      lastProbe = b.s;
      try {
        ratio=null;const live = traffic.speedNear(a.x, a.z, 140);
        if (live && live.n >= 3 && live.ratio > 0.08) {
          ratio=Math.min(1,Math.max(.2,live.ratio));
        }
      } catch (e) { /* ignore */ }
    }
    if ((a.ff || 45) <= 45) mph = Math.min(mph, ff * Math.max(0.4, factor - 0.05));
    if(ratio)mph=Math.min(ff,ff*ratio*.7+mph*.3);
    if(fresh){mph=Math.min(ff,a.measuredMph);measured+=ds}
    liveSec += ds / (Math.max(3,mph) * MPH);
    if (a.ref && a.ref !== lastRef) {
      lastRef = a.ref;
      if (refs.length < 6) refs.push(a.ref);
    }
  }
  const miles = path[path.length - 1].s / 1609.344;
  const minutes = liveSec / 60;
  const freeMin = freeSec / 60;
  return {
    miles,
    measuredMiles:measured/1609.344,
    minutes,
    freeMin,
    delayMin: Math.max(0, minutes - freeMin),
    refs,
  };
}
