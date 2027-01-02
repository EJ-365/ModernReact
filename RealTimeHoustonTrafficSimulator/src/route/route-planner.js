import {matchesAddress,streetQuery} from './address-match.js';
/**
 * Route planner — A→B on Houston OSM roads with traffic-aware ETA + alternate avoiding jams.
 */
import * as THREE from 'three';
import { planRoutesWithAlt, estimateRouteEta, nearestCw } from './houston-route.js';
import { attachPlaceSearch } from '../ui/place-search.js';

function fmtMin(m) {
  if (!Number.isFinite(m) || m < 0.5) return '<1 min';
  if (m < 60) return Math.round(m) + ' min';
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return h + ' hr' + (r ? ' ' + r + ' min' : '');
}

function tubeFor(path, col, op, radScale) {
  if (!path || path.length < 2) return null;
  const step = Math.max(1, Math.floor(path.length / 280));
  const pts = [];
  for (let i = 0; i < path.length; i += step) {
    const p = path[i];
    pts.push(new THREE.Vector3(p.x, (p.y || 0.3) + 3, p.z));
  }
  const last = path[path.length - 1];
  pts.push(new THREE.Vector3(last.x, (last.y || 0.3) + 3, last.z));
  if (pts.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(pts);
  const len = path[path.length - 1].s;
  const rad = Math.min(22, Math.max(5, len / 700)) * (radScale || 1);
  const segs = Math.min(500, Math.max(24, pts.length * 3));
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, segs, rad, 6, false),
    new THREE.MeshBasicMaterial({
      color: col, transparent: true, opacity: op, depthWrite: false, depthTest: false, fog: false,
    }),
  );
  mesh.renderOrder = 7;
  return mesh;
}

export function createRoutePlanner({
  scene, cam, camGoal, geoToWorld, $,
  getTraffic, getRoads, getUserGeo, requestGeo,
  getCamViews, startTourDrive, geocode: lookup = null, suggest: online = null, local = () => [],
}) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cache=new Map();
  function remember(key,rows){
    if(rows.length){cache.set(key,rows);if(cache.size>80)cache.delete(cache.keys().next().value);}
    return rows;
  }
  async function suggest(q,signal){
    const key='suggest:'+q.toLowerCase().replace(/\s+/g,' ');
    if(cache.has(key))return cache.get(key);
    const hits=local(q);
    if(hits.length&&!q.includes(',')&&!/^\d/.test(q))return hits;
    const num=q.trim().match(/^(\d+[a-z]?)\s+(.+)/i);
    const nearby=num?local(num[2],true).filter(r=>r.street):[];
    const found=online?await online(q,signal).catch(e=>{if(signal?.aborted)throw e;return []}):[];
    if(!num)return remember(key,found.length?found:hits);
    const exact=found.filter(r=>r.house&&matchesAddress(q,r,true));
    const seen=new Set();
    const rows=[...exact,...found.filter(r=>r.street),...nearby].filter(r=>{
      const id=[r.n,r.lat??r.x,r.lon??r.lng??r.z].join('|');
      if(seen.has(id))return false;seen.add(id);return true;
    });
    return exact.length?remember(key,rows):rows;
  }
  async function geocode(q){
    const hits=local(q);
    if(hits.length && !q.includes(',') && !/^\d/.test(q))return hits;
    const key='find:'+q.toLowerCase();
    const result=cache.get(key)||remember(key,lookup?await lookup(q):[]);
    if(/^\d+[a-z]?\s/i.test(q))return result.filter(r=>r.house&&matchesAddress(q,r));
    return result.length?result:hits;
  }
  const places = [];
  let placeId = 0;
  const state = {
    path: null, altPath: null, from: null, to: null, eta: null, altEta: null,
    line: null, planning: false, useAlt: false, jamRefs: [],
  };

  function push(g, n, x, z, key) {
    places.push({ id: key || ('r' + (placeId++)), g, n, x, z });
  }

  /** Exact same targets as Fly-to district — highest accuracy for named places */
  function syncFromCamViews() {
    const views = typeof getCamViews === 'function' ? getCamViews() : null;
    const sel = $('locSelect');
    if (!views || !sel) return;
    const seen = new Set(places.map((p) => p.id));
    for (const opt of sel.querySelectorAll('option')) {
      const id = opt.value;
      if (!id || id === 'city' || id === 'freeway' || !views[id]) continue;
      if (seen.has('v:' + id)) continue;
      const t = views[id].target;
      if (!t || t.length < 2) continue;
      const grp = (opt.parentElement && opt.parentElement.label) || 'Places';
      push(grp, opt.textContent.trim(), t[0], t[1], 'v:' + id);
      seen.add('v:' + id);
    }
  }

  fetch('/data/houston/places.json').then((r) => r.json()).then((d) => {
    /* every OSM-named place in the metro: cities, suburbs, neighbourhoods, subdivisions and rural localities */
    const G = ['Cities & towns', 'Cities & towns', 'Suburbs & communities', 'Neighbourhoods & subdivisions', 'Localities'];
    for (const [x, z, rk, n] of d.p || []) push(G[Math.min(4, rk)], n, x, z);
    syncFromCamViews();
    fillSelects();
  }).catch(() => { syncFromCamViews(); fillSelects(); });
  /* CAM_VIEWS fills after airports/POIs boot — refresh once more */
  setTimeout(() => { syncFromCamViews(); fillSelects(); }, 2500);

  function fillSelects() {
    syncFromCamViews();
    const groups = {};
    places.forEach((p) => { (groups[p.g] || (groups[p.g] = [])).push(p); });
    const body = Object.entries(groups).map(([g, l]) =>
      '<optgroup label="' + g + '">'
      + l.slice().sort((a, b) => a.n.localeCompare(b.n))
        .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.n) + '</option>').join('')
      + '</optgroup>').join('');
    const head = '<option value="me">My location (GPS)</option>'
      + '<option value="cam">Map centre (camera)</option>';
    for (const id of ['routeFrom', 'routeTo']) {
      const sel = $(id);
      if (!sel) continue;
      const keep = sel.value;
      sel.innerHTML = head + body;
      if (id === 'routeFrom') sel.value = keep && [...sel.options].some((o) => o.value === keep) ? keep : 'me';
      else {
        const gall = places.find((p) => /galleria/i.test(p.n));
        sel.value = keep && [...sel.options].some((o) => o.value === keep) ? keep
          : (gall ? gall.id : (places.find((p) => /downtown/i.test(p.n)) || places[0] || {}).id || 'cam');
      }
      attachPlaceSearch(sel, {
        remote: geocode ? (q,force,signal) => (force?geocode(q):suggest(q,signal)).then((list) => list.filter(r=>!/^\d+[a-z]?\s/i.test(q)||r.house&&matchesAddress(q,r)).map((r) => {
          const id = 'g:' + r.key; if (!places.some((p) => p.id === id)) push('Addresses', r.n, r.x, r.z, id);
          return { id, label: r.n };
        })) : null,
        placeholder: id === 'routeFrom' ? 'Search from…' : 'Search destination…',
        ariaLabel: id === 'routeFrom' ? 'Search route from' : 'Search route to',
        size: 8,
      });
    }
  }

  function resolvePoint(val) {
    if (val === 'cam') return { x: cam.target.x, z: cam.target.z, n: 'Map centre' };
    if (val === 'me') {
      const g = getUserGeo && getUserGeo();
      if (g && Number.isFinite(g.lat) && Date.now()-g.at<60000) {
        const w = geoToWorld(g.lat, g.lng);
        if (Math.hypot(w.x - 60, w.z - 60) < 90000) {
          return { x: w.x, z: w.z, n: 'Your location', lat: g.lat, lng: g.lng };
        }
      }
      return null;
    }
    const p = places.find((q) => q.id === val);
    return p ? { x: p.x, z: p.z, n: p.n } : null;
  }

  /** Snap pin to the real carriageway used for routing — cuts off-road start/end error */
  function snapToRoad(T, pt, label) {
    if (!T || !pt) return pt;
    const hit = (/^g:/.test(pt.id||'') && nearestCw(T.carriageways,pt.x,pt.z,180,false))
      || nearestCw(T.carriageways, pt.x, pt.z, 12000, true)
      || nearestCw(T.carriageways, pt.x, pt.z, 28000, false);
    if (!hit) return pt;
    const f = hit.c.f, i = hit.i;
    const road = hit.c.ref || hit.c.h || 'road';
    return {
      x: f.pts[2 * i],
      z: f.pts[2 * i + 1],
      n: pt.n, id: pt.id, hx: pt.x, hz: pt.z,
      snap: road,
      snapD: Math.hypot(f.pts[2 * i] - pt.x, f.pts[2 * i + 1] - pt.z),
      label,
    };
  }

  function setStatus(t) {
    const el = $('routeEta');
    if (el) el.textContent = t;
  }

  function clearLine() {
    if (state.line) {
      scene.remove(state.line);
      state.line.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      state.line = null;
    }
  }

  function drawRoutes(primary, alt, activeAlt) {
    clearLine();
    if (!primary || primary.length < 2) return;
    const g = new THREE.Group();
    g.name = 'hts-drive-route';
    if (alt && alt.length > 1) {
      const dim = tubeFor(alt, 0x3dd68c, activeAlt ? 0.9 : 0.35, activeAlt ? 1 : 0.75);
      if (dim) { dim.renderOrder = activeAlt ? 8 : 5; g.add(dim); }
    }
    const main = tubeFor(primary, 0xe8a838, activeAlt ? 0.28 : 0.9, activeAlt ? 0.75 : 1);
    if (main) { main.renderOrder = activeAlt ? 5 : 8; g.add(main); }
    const path = activeAlt && alt ? alt : primary;
    const a = path[0], b = path[path.length - 1];
    const rad = Math.min(14, Math.max(3.5, path[path.length - 1].s / 900));
    const mkPin = (p, col) => {
      const pin = new THREE.Mesh(
        new THREE.SphereGeometry(rad * 2.4, 12, 10),
        new THREE.MeshBasicMaterial({ color: col, depthWrite: false, fog: false }),
      );
      pin.position.set(p.x, (p.y || 0.3) + 3.5, p.z);
      pin.renderOrder = 9;
      g.add(pin);
    };
    mkPin(a, 0x3dd68c);
    mkPin(b, 0xff6b5e);
    scene.add(g);
    state.line = g;
  }

  function fitCamera(path) {
    if (!path || !camGoal) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < path.length; i += Math.max(1, (path.length / 40) | 0)) {
      const p = path[i];
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const span = Math.max(x1 - x0, z1 - z0, 800);
    camGoal.target.set(cx, 0, cz);
    camGoal.radius = Math.min(14000, Math.max(900, span * 0.85));
    camGoal.phi = 0.95;
  }

  async function waitTraffic(ms,ticket) {
    const t0 = performance.now();
    while (ticket===planVersion && performance.now() - t0 < (ms || 14000)) {
      const T = getTraffic && getTraffic();
      if (T && T.carriageways && T.carriageways.length > 40) return T;
      setStatus('Loading Houston roads… your route will plan automatically when they are ready.');
      await new Promise((r) => setTimeout(r, 250));
    }
    return getTraffic && getTraffic();
  }

  /** Stream tiles along the corridor so both ends share one connected graph */
  /* update() is skipped while another tile load is in flight, so await each corridor point (with retries)
     and pin the corridor so the camera's own streaming can't evict the far end before routing */
  async function preloadCorridor(R, from, to,ticket) {
    if (!R || !R.update) return;
    const steps = 6, pts = [];
    for (let i = 0; i <= steps; i++) { const t = i / steps; pts.push([from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t]); }
    if (R.update.setPins) R.update.setPins(pts);
    for (const [x, z] of [pts[0], pts[steps], ...pts.slice(1, steps)]) {
      for (let k = 0; k < 3; k++) { if(ticket!==planVersion)return; await R.update(x, z, 0); await new Promise((r) => setTimeout(r, 40)); }
    }
  }

  function refreshStatus() {
    const path = state.useAlt && state.altPath ? state.altPath : state.path;
    const eta = state.useAlt && state.altEta ? state.altEta : state.eta;
    if (!path || !eta || !state.from || !state.to) return;
    const via = eta.refs.length ? ' via ' + eta.refs.slice(0, 3).join(' · ') : '';
    const delay = eta.delayMin >= 2 ? ' · +' + Math.round(eta.delayMin) + ' min traffic' : '';
    const mode = state.useAlt ? 'Alternate route' : state.altPath?'Recommended':'Suggested route';
    let jam = '';
    if (!state.useAlt && state.jamRefs.length) {
      jam = ' · Traffic on ' + state.jamRefs.slice(0, 2).join(' / ');
    }
    const snap = (state.from.snap ? ' from ' + state.from.snap : '')
      + (state.to.snap ? ' to ' + state.to.snap : '');
    const el = $('routeEta');
    if (!el) return;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const arrive = new Date(Date.now() + eta.minutes * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit',timeZone:'America/Chicago' });
    const other = state.useAlt ? state.eta : state.altEta;
    const diff=other?Math.round(Math.abs(other.minutes-eta.minutes)):0;
    const cmp=other?(state.useAlt?'Recommended':'Alternate')+' · '+fmtMin(other.minutes)+' · '+other.miles.toFixed(1)+' mi · '+(diff?diff+' min '+(other.minutes<eta.minutes?'faster':'longer'):'similar ETA'):'No comparable alternate found';
    const coverage=eta.measuredMiles>0?eta.measuredMiles.toFixed(1)+' mi with TranStar estimates · rest modeled':'Modeled travel time';
    const col = eta.delayMin >= 8 ? '#ff6b5b' : eta.delayMin >= 2 ? '#f5b642' : '#5fd38a';
    el.innerHTML = '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap">'
      + '<b style="font-size:20px;color:' + col + '">' + esc(fmtMin(eta.minutes)) + '</b>'
      + '<span>' + eta.miles.toFixed(1) + ' mi</span><span style="opacity:.8">arrive ' + esc(arrive) + ' CT</span></div>'
      + '<div style="margin-top:2px">' + esc(mode + via + delay) + '</div>'
      + '<div style="margin-top:2px;opacity:.85">' + esc(state.from.n + ' → ' + state.to.n + snap) + '</div>'
      + '<div style="margin-top:6px;color:#98b8c8">'+esc(coverage)+'</div>'
      + (cmp ? '<div style="margin-top:2px;opacity:.7">' + esc(cmp) + '</div>' : '')
      + (jam ? '<div style="margin-top:2px;color:#f5b642">' + esc(jam.replace(/^ · /, '')) + '</div>' : '');
  }

  // Refresh the two planned routes without rebuilding the road graph.
  function updateEstimates(){
    if(document.hidden||state.planning||!state.path||!$('routeEta')?.querySelector('b'))return;
    const traffic=getTraffic?.();
    state.eta=estimateRouteEta(state.path,traffic);
    state.altEta=state.altPath?estimateRouteEta(state.altPath,traffic):null;
    refreshStatus();
  }
  setInterval(updateEstimates,30000);
  document.addEventListener('visibilitychange',updateEstimates);
  let planVersion=0;
  async function plan() {
    const ticket=++planVersion;
    state.planning = true;
    state.useAlt = false;
    const driveBtn = $('routeDrive');
    const altBtn = $('routeAlt');
    if (driveBtn) driveBtn.disabled = true;
    if (altBtn) { altBtn.disabled = true; altBtn.style.display = 'none'; }
    try {
      const fromSel = $('routeFrom'), toSel = $('routeTo');
      if (fromSel && fromSel.value === 'me' && typeof requestGeo === 'function') {
        setStatus('Getting your GPS…');
        await new Promise((res) => {
          let done = false;
          const fin = () => { if (!done) { done = true; res(); } };
          requestGeo(fin);
          setTimeout(fin, 15500);
        });
      }
      if(ticket!==planVersion)return;
      let from = resolvePoint(fromSel && fromSel.value);
      let to = resolvePoint(toSel && toSel.value);
      if (!from || !to) { setStatus(!from && fromSel?.value==='me'?'Location unavailable. Enable location or choose a From point.':'Pick a From and To place.'); return; }
      if (Math.hypot(from.x - to.x, from.z - to.z) < 80) {
        setStatus('From and To are too close — pick different places.');
        return;
      }
      setStatus('Loading roads for ' + from.n + ' → ' + to.n + '…');
      const R = getRoads && getRoads();
      await preloadCorridor(R, from, to,ticket);
      if(ticket!==planVersion)return;
      await new Promise((r) => setTimeout(r, 400));
      if(ticket!==planVersion)return;
      const T = await waitTraffic(90000,ticket);
      if(ticket!==planVersion)return;
      if (!T || !T.carriageways || T.carriageways.length < 10) {
        setStatus('Roads not ready yet — wait a moment and try again.');
        return;
      }
      /* Warm traffic sim near both ends so cong is real before we cost the edges */
      if (typeof T.tick === 'function') {
        T.tick(0.05, from.x, from.z, 4000);
        T.tick(0.05, to.x, to.z, 4000);
        T.tick(0.05, (from.x + to.x) / 2, (from.z + to.z) / 2, 5000);
      }
      // Route from the original pin. The driving graph projects onto local streets.
      to = snapToRoad(T, to, 'B');
      setStatus('Routing ' + from.n + ' → ' + to.n + '…');
      const pack = planRoutesWithAlt(T, from.x, from.z, to.x, to.z);
      if (!pack || !pack.primary) {
        clearLine();
        state.path = state.altPath = null;
        setStatus('No driveable route found. Wait for local streets to load or choose a nearby starting point.');
        return;
      }
      state.from = from;
      state.to = to;
      state.path = pack.primary.path;
      state.eta = estimateRouteEta(state.path, T);
      state.altPath = pack.alt ? pack.alt.path : null;
      state.altEta = state.altPath ? estimateRouteEta(state.altPath, T) : null;
      state.jamRefs = pack.jamRefs || [];
      state.useAlt = false;
      drawRoutes(state.path, state.altPath, false);
      fitCamera(state.path);
      refreshStatus();
      if (driveBtn) driveBtn.disabled = false;
      if (altBtn && state.altPath) {
        altBtn.style.display = '';
        altBtn.disabled = false;
        altBtn.textContent='View alternate';
      }
      console.log('%cRoute: ' + state.eta.miles.toFixed(1) + ' mi, ~' + Math.round(state.eta.minutes) + ' min'
        + (state.altPath ? ' · alt available' : ''), 'color:#e8a838');
    } catch(error) {
      if(ticket===planVersion)setStatus('Could not load this route. Try a nearby starting point.');
      console.warn('Houston routing',error);
    } finally {
      if(ticket===planVersion)state.planning = false;
    }
  }

  function toggleAlt() {
    if (!state.altPath) return;
    state.useAlt = !state.useAlt;
    drawRoutes(state.path, state.altPath, state.useAlt);
    fitCamera(state.useAlt ? state.altPath : state.path);
    const altBtn = $('routeAlt');
    if (altBtn) altBtn.textContent = state.useAlt ? 'Use fastest route' : 'View alternate';
    refreshStatus();
  }

  function clear() {
    planVersion++;
    state.planning=false;
    getRoads?.()?.update?.setPins?.([]);
    if($('addrList'))$('addrList').replaceChildren();
    clearLine();
    state.path = state.altPath = null;
    state.from = state.to = null;
    state.eta = state.altEta = null;
    state.useAlt = false;
    state.jamRefs = [];
    setStatus('Pick From / To, then Plan route.');
    const driveBtn = $('routeDrive');
    const altBtn = $('routeAlt');
    if (driveBtn) driveBtn.disabled = true;
    if (altBtn) { altBtn.disabled = true; altBtn.style.display = 'none'; }
  }

  function driveIt() {
    const path = state.useAlt && state.altPath ? state.altPath : state.path;
    if (!state.to || !path) {
      setStatus('Plan a route first, then Drive it.');
      return;
    }
    if (typeof startTourDrive === 'function') {
      startTourDrive({ n: state.to.n, x: state.to.x, z: state.to.z, addr: /^g:/.test(state.to.id || ''), ...(state.to.hx != null && /^g:/.test(state.to.id || '') ? { x: state.to.hx, z: state.to.hz } : {}) }, { origin: state.from, route: path });
      setStatus('Driving ' + state.from.n + ' → ' + state.to.n + ' on the planned route…');
    } else {
      setStatus('Tour not ready — try Start tour in Tour Houston.');
    }
  }

  const planBtn = $('routePlan');
  if (planBtn) planBtn.addEventListener('click', () => { plan(); });
  const swapBtn = $('routeSwap');
  if (swapBtn) swapBtn.addEventListener('click', () => {
    const f = $('routeFrom'), t = $('routeTo');
    if (!f || !t) return;
    const fv = f.value, tv = t.value;
    if(!f.selectedOptions.length||!t.selectedOptions.length)return;
    if(![...f.options].some(o=>o.value===tv))f.add(new Option(t.selectedOptions[0].text,tv));
    if(![...t.options].some(o=>o.value===fv))t.add(new Option(f.selectedOptions[0].text,fv));
    f.value = tv; t.value = fv;
    f.dispatchEvent(new Event('change', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true }));
    if (state.path) plan();
  });
  const clearBtn = $('routeClear');
  if (clearBtn) clearBtn.addEventListener('click', () => clear());
  const driveBtn = $('routeDrive');
  if (driveBtn) {
    driveBtn.disabled = true;
    driveBtn.addEventListener('click', () => driveIt());
  }
  const altBtn = $('routeAlt');
  if (altBtn) {
    altBtn.style.display = 'none';
    altBtn.disabled = true;
    altBtn.addEventListener('click', () => toggleAlt());
  }
  fillSelects();
  setStatus('Pick From / To, then Plan route.');

  /* Drive to an address: geocode → pick a result → plan from GPS (or map centre) → Drive it */
  const addrForm = $('addrForm'), addrQ = $('addrQ'), addrList = $('addrList');
  async function goToAddress(r) {
    const id = 'g:' + r.key, toSel = $('routeTo'), fromSel = $('routeFrom');
    if (!places.some((p) => p.id === id)) push('Addresses', r.n, r.x, r.z, id);
    if (toSel && ![...toSel.options].some((o) => o.value === id)) toSel.appendChild(new Option(r.n, id));
    if (toSel) { toSel.value = id; toSel.dispatchEvent(new Event('change', { bubbles: true })); }
    if (fromSel && fromSel.value === id) fromSel.value = 'me';
    if (addrList) addrList.innerHTML = '<div class="sublabel">Planning a route to <b>' + esc(r.n) + '</b>… Press <b>Drive it</b> when it is ready.</div>';
    await plan();
    if(toSel?.value===id && addrList)addrList.textContent=state.path && state.to?.id===id?'Route ready. Select Drive it to begin.':'';
    const g = $('tourRouteGrp'); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  let revision=0,tmr=0,ctl=null,sugg=[],hi=-1;
  if (addrForm && addrQ && addrList && geocode) {
    addrForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearTimeout(tmr);ctl?.abort();sugg=[];hi=-1;
      const rev=++revision;
      const q = addrQ.value.trim(); if (q.length < 3) return;
      addrList.innerHTML = '<div class="sublabel">Searching…</div>';
      let list = [];
      try { list = await geocode(q); } catch (err) { list = []; }
      if(rev!==revision)return;
      if (!list.length) { addrList.innerHTML = '<div class="sublabel">No Houston-area match. Add the city or ZIP, e.g. “1600 Smith St, Houston TX 77002”.</div>'; return; }
      addrList.innerHTML = '';
      for (const r of list.slice(0, 6)) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.setAttribute('role', 'option');
        b.style.cssText = 'text-align:left;white-space:normal;line-height:1.25;padding:6px 8px';
        b.textContent = r.n + (r.src ? '  ·  ' + r.src : '');
        b.addEventListener('click', () => goToAddress(r));
        addrList.appendChild(b);
      }
      if (list.length === 1) goToAddress(list[0]);
    });
    /* suggestions while typing: debounced, previous request aborted, arrow keys + Enter to pick */
    if (suggest) {

      const pick = async (r) => {
        const pickRev=++revision;clearTimeout(tmr);ctl?.abort();
        const q = addrQ.value.trim(), num = (q.match(/^\s*(\d+[a-z]?)\b/i) || [])[1];
        addrQ.value = r.n;
        /* typed a house number but the match is the street: ask the geocoders for the exact house */
        if (num && !r.house) {
          addrList.innerHTML = '<div class="sublabel">Finding ' + esc(num) + ' ' + esc(r.n) + '…</div>';
          let L = [];
          try { L=await geocode(streetQuery(q,r)); }catch{}
          if(pickRev!==revision)return;
          if(L.length>1){
            addrQ.value=q;sugg=L.map(r=>({...r,house:true}));hi=-1;paint();return;
          }
          if (L.length) { addrQ.value = L[0].n; return goToAddress(L[0]); }
          addrQ.value=q;addrList.textContent='House number unconfirmed. Add the city and ZIP or choose a nearby intersection.';
          return;
        }
        goToAddress(r);
      };
      const paint = () => {
        addrList.innerHTML = '';
        sugg.forEach((r, i) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (i === hi ? ' on' : ''); b.setAttribute('role', 'option');
          b.setAttribute('aria-selected', i === hi ? 'true' : 'false');
          b.style.cssText = 'text-align:left;white-space:normal;line-height:1.25;padding:6px 8px';
          b.textContent = (r.house ? '\u{1F3E0} ' : r.street ? '\u{1F6E3}\uFE0F ' : '\u{1F4CD} ') + r.n;
          b.addEventListener('mousedown', (e) => e.preventDefault());
          b.addEventListener('click', () => { sugg = []; pick(r); });
          if(r.street&&/^\d/.test(addrQ.value))b.textContent+=' · verify number';
          addrList.appendChild(b);
        });
      };
      addrQ.addEventListener('input', () => {
        const rev=++revision; sugg=[]; hi=-1; addrList.replaceChildren();
        clearTimeout(tmr); if (ctl) ctl.abort();
        const q = addrQ.value.trim();
        if (q.length < 3) { sugg = []; hi = -1; addrList.innerHTML = ''; return; }
        const numbered=q.match(/^\d+[a-z]?\s+(.+)/i);
        sugg=cache.get('suggest:'+q.toLowerCase().replace(/\s+/g,' '))??(numbered?local(numbered[1],true).filter(r=>r.street):local(q));
        paint();
        tmr = setTimeout(async () => {
          if(rev!==revision)return;
          ctl = new AbortController();
          try { const next=await suggest(q,ctl.signal); if(rev!==revision||hi>=0)return; sugg=next.slice(0,6); } catch (e) { if (e && e.name === 'AbortError') return; sugg = []; }
          if (rev!==revision||addrQ.value.trim() !== q||hi>=0) return;
          hi = -1; paint();
          if (!sugg.length) addrList.innerHTML = '<div class="sublabel">No suggestions yet — keep typing or press Find.</div>';
        }, 120);
      });
      addrQ.addEventListener('keydown', (e) => {
        if(e.key==='Escape'){revision++;clearTimeout(tmr);ctl?.abort();sugg=[];addrList.replaceChildren();return;}
        if (!sugg.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = (hi + (e.key === 'ArrowDown' ? 1 : sugg.length - 1)) % sugg.length; paint(); }
        else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); const r = sugg[hi]; sugg = []; pick(r); }
        else if (e.key === 'Escape') { sugg = []; addrList.innerHTML = ''; }
      });
    }
  }

  return {
    plan, clear, driveIt, toggleAlt, goToAddress,
    suggest, geocode,
    get path() { return state.useAlt && state.altPath ? state.altPath : state.path; },
    get eta() { return state.useAlt && state.altEta ? state.altEta : state.eta; },
  };
}
