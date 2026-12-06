/**
 * Fireworks: realistic aerial shells over Houston show sites.
 *
 * One additive THREE.Points cloud (pooled particles, no per-frame allocation) drawn only while a show runs.
 * Shells rise on a gold spark trail, burst at 120-220 m into real shell types (peony, chrysanthemum with
 * trailing stars, gold willow, ring, crossette, glitter), stars follow gravity + air drag and cool from
 * their metal-salt colour (strontium red, barium green, copper blue, sodium gold, magnesium white) to an
 * orange ember. Booms are delayed by the speed of sound from the camera.
 * Auto shows at night Dec 20 - Jan 1 and July 4; any time from the panel button.
 */
import * as THREE from 'three';

const N = 12000;
const COLORS = [[1, 0.16, 0.12], [0.2, 1, 0.3], [0.25, 0.45, 1], [1, 0.72, 0.25], [1, 0.95, 0.85], [0.8, 0.3, 1], [1, 0.45, 0.1], [0.3, 0.95, 1]];
/* real show sites: Discovery Green, Eleanor Tinsley Park (Freedom Over Texas), Kemah Boardwalk, Sugar Land Town Square, The Woodlands Waterway */
const SITES = [['Downtown Houston', 29.7535, -95.3593], ['Eleanor Tinsley Park', 29.7616, -95.3818], ['Kemah Boardwalk', 29.5466, -95.0206],
  ['Sugar Land Town Square', 29.5965, -95.6225], ['The Woodlands Waterway', 30.1617, -95.4619]];

export function createFireworks({ scene, camera, geoToWorld, getTarget = null, scale = 1, panel = null }) {
  const k = scale;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), siz = new Float32Array(N);
  const vel = new Float32Array(N * 3), base = new Float32Array(N * 3), life = new Float32Array(N), maxL = new Float32Array(N);
  const kind = new Uint8Array(N), size0 = new Float32Array(N), drag = new Float32Array(N), grav = new Float32Array(N), aux = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage);
  const aSiz = new THREE.BufferAttribute(siz, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('color', aCol); geo.setAttribute('size', aSiz);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 700 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uPx;
      void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size>0.0?clamp(size*uPx/max(1.0,-mv.z),1.5,72.0):0.0; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5)discard;
      float a=1.0-smoothstep(0.0,0.5,r); a*=a; float core=1.0-smoothstep(0.0,0.16,r); gl_FragColor=vec4(vC*a*1.7+vec3(core*0.5)*a,a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 5; pts.name = 'fireworks';
  scene.add(pts);

  let head = 0, alive = 0, showT = 0, showDur = 0, nextShell = 0, site = null, siteName = '', nextAuto = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function spawn(x, y, z, vx, vy, vz, c, l, s, kd, dr, gv, ax = 0) {
    const i = head; head = (head + 1) % N; const j = i * 3;
    if (life[i] <= 0) alive++;
    pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
    base[j] = c[0]; base[j + 1] = c[1]; base[j + 2] = c[2];
    life[i] = maxL[i] = l; size0[i] = s; kind[i] = kd; drag[i] = dr; grav[i] = gv; aux[i] = ax;
    return i;
  }
  /* ---- sound: one shared noise buffer, filtered per boom ---- */
  let ac = null, noise = null;
  function audio() {
    if (window.HTS_FW_SOUND === false) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    return ac.state === 'running' ? ac : null;
  }
  function boom(x, y, z, big, crackle) {
    const a = audio(); if (!a) return;
    const dist = camera.position.distanceTo(_v.set(x, y, z)) / k;
    if (dist > 9000) return;
    const t0 = a.currentTime + Math.min(4, dist / 343), vol = Math.min(0.55, 260 / (dist + 180)) * (big ? 1 : 0.7);
    const src = a.createBufferSource(); src.buffer = noise;
    const f = a.createBiquadFilter(); f.type = crackle ? 'highpass' : 'lowpass'; f.frequency.value = crackle ? 2600 : 260 + 2400 / (1 + dist / 300);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (crackle ? 0.9 : 1.4));
    src.connect(f).connect(g).connect(a.destination); src.start(t0); src.stop(t0 + 1.5);
  }
  const _v = new THREE.Vector3();

  function launch() {
    const ox = site.x + rnd(-60, 60) * k, oz = site.z + rnd(-60, 60) * k;
    const apex = rnd(120, 220), vy = Math.sqrt(2 * 9.8 * apex);
    const type = Math.floor(Math.random() * 6), c = COLORS[Math.floor(Math.random() * COLORS.length)];
    const c2 = Math.random() < 0.35 ? COLORS[Math.floor(Math.random() * COLORS.length)] : c;
    spawn(ox, site.y, oz, rnd(-3, 3) * k, vy * k, rnd(-3, 3) * k, [1, 0.75, 0.35], 9, 2.2 * k, 2, 0.02, 9.8 * k, type + COLORS.indexOf(c) * 8 + COLORS.indexOf(c2) * 64);
  }
  function burst(x, y, z, code) {
    const type = code % 8, c = COLORS[Math.floor(code / 8) % 8], c2 = COLORS[Math.floor(code / 64) % 8];
    spawn(x, y, z, 0, 0, 0, [1, 0.95, 0.85], 0.12, 60 * k, 5, 0, 0); /* flash */
    const n = type === 3 ? 90 : type === 2 ? 140 : 170, sp = rnd(70, 92) * k; /* real stars leave at ~80 m/s and drag stops them at a 60-75 m radius */
    const ax = Math.random() * Math.PI, az = Math.random() * Math.PI; /* ring tilt */
    for (let i = 0; i < n; i++) {
      let dx, dy, dz;
      if (type === 3) { const a = (i / n) * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a) * Math.cos(ax); dz = Math.sin(a) * Math.sin(ax) + Math.cos(az) * 0.05; }
      else { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u); dx = s * Math.cos(a); dy = u; dz = s * Math.sin(a); }
      const v = sp * (type === 3 ? 1 : rnd(0.82, 1.0)), cc = i & 1 ? c : c2;
      if (type === 2) spawn(x, y, z, dx * v * 0.42, dy * v * 0.42, dz * v * 0.42, [1, 0.68, 0.22], rnd(3.6, 4.6), 3.4 * k, 3, 0.55, 4.5 * k); /* gold willow: high drag, long droop */
      else if (type === 1) spawn(x, y, z, dx * v, dy * v, dz * v, cc, rnd(1.6, 2.2), 4.2 * k, 1, 1.1, 9.8 * k); /* chrysanthemum: trails sparks */
      else if (type === 4) spawn(x, y, z, dx * v * 0.8, dy * v * 0.8, dz * v * 0.8, cc, rnd(0.8, 1.0), 4.4 * k, 6, 1.0, 9.8 * k); /* crossette: splits */
      else if (type === 5) spawn(x, y, z, dx * v, dy * v, dz * v, [1, 0.97, 0.9], rnd(1.4, 2.0), 3.0 * k, 4, 1.2, 9.8 * k); /* glitter */
      else spawn(x, y, z, dx * v, dy * v, dz * v, cc, rnd(1.5, 2.1), 4.6 * k, 0, 1.2, 9.8 * k); /* peony */
    }
    boom(x, y, z, true, false);
    if (type === 5) boom(x, y, z, false, true);
  }

  function show(i = null) {
    let s = null;
    if (i != null && SITES[i]) s = SITES[i];
    else {
      /* nearest show site to what the camera is looking at */
      let best = 1e18; const t = (getTarget && getTarget()) || camera.position;
      for (const q of SITES) { const w = geoToWorld(q[1], q[2]), d = (w.x - t.x) ** 2 + (w.z - t.z) ** 2; if (d < best) { best = d; s = q; } }
    }
    const w = geoToWorld(s[1], s[2]);
    site = { x: w.x, y: 2 * k, z: w.z }; siteName = s[0];
    try { if (ac && ac.state !== 'running') ac.resume(); else audio(); } catch (e) { /* ignore */ }
    showT = 0; showDur = 75; nextShell = 0; pts.visible = true;
    return siteName;
  }

  function update(dt, nightF = 1) {
    if (!pts.visible) {
      const d = new Date(), m = d.getMonth(), day = d.getDate(), now = Date.now();
      const season = (m === 11 && day >= 20) || (m === 0 && day === 1) || (m === 6 && day === 4);
      if (season && nightF > 0.7 && now > nextAuto) { nextAuto = now + 6 * 60 * 1000; show(Math.floor(Math.random() * SITES.length)); }
      return;
    }
    dt = Math.min(dt, 0.05);
    mat.uniforms.uPx.value = (innerHeight * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5);
    if (site && showT < showDur) {
      showT += dt; nextShell -= dt;
      const finale = showT > showDur - 9;
      if (nextShell <= 0) { launch(); if (finale) { launch(); launch(); } nextShell = finale ? rnd(0.12, 0.3) : rnd(0.5, 1.7); }
    }
    let any = 0;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      const j = i * 3;
      life[i] -= dt;
      if (life[i] <= 0) {
        alive--; siz[i] = 0;
        if (kind[i] === 2) burst(pos[j], pos[j + 1], pos[j + 2], aux[i]);
        else if (kind[i] === 6) for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + aux[i]; spawn(pos[j], pos[j + 1], pos[j + 2], Math.cos(a) * 26 * k, rnd(-3, 3) * k, Math.sin(a) * 26 * k, [base[j], base[j + 1], base[j + 2]], rnd(0.9, 1.3), 3.4 * k, 0, 1.4, 9.8 * k); }
        continue;
      }
      any++;
      const f = Math.exp(-drag[i] * dt);
      vel[j] *= f; vel[j + 1] = vel[j + 1] * f - grav[i] * dt; vel[j + 2] *= f;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      const kd = kind[i], t = life[i] / maxL[i];
      if (kd === 2) { /* rising shell: bursts at apex, leaves a gold spark trail */
        if (vel[j + 1] <= 2 * k) { life[i] = 0.0001; }
        if (Math.random() < 0.8) spawn(pos[j], pos[j + 1], pos[j + 2], rnd(-2, 2) * k, rnd(-4, 0) * k, rnd(-2, 2) * k, [1, 0.6, 0.2], rnd(0.3, 0.6), 1.5 * k, 7, 2.5, 3 * k);
      } else if (kd === 1 && Math.random() < 0.3) {
        spawn(pos[j], pos[j + 1], pos[j + 2], 0, -1 * k, 0, [1, 0.62, 0.25], rnd(0.4, 0.8), 1.7 * k, 7, 3, 2 * k);
      } else if (kd === 3 && Math.random() < 0.12) {
        spawn(pos[j], pos[j + 1], pos[j + 2], 0, -0.5 * k, 0, [1, 0.55, 0.15], rnd(0.8, 1.4), 1.9 * k, 7, 3, 1.2 * k);
      }
      /* colour: full salt colour, then cooling to an orange ember; glitter strobes */
      let b = kd === 5 ? 3 * t : Math.pow(t, 0.5) * 1.15;
      if (kd === 4 && Math.random() < 0.45) b *= 0.15;
      const em = t < 0.3 ? 1 - t / 0.3 : 0;
      col[j] = (base[j] * (1 - em) + 1.0 * em) * b; col[j + 1] = (base[j + 1] * (1 - em) + 0.42 * em) * b; col[j + 2] = (base[j + 2] * (1 - em) + 0.1 * em) * b;
      siz[i] = size0[i] * (kd === 5 ? 1 + 2 * t : 0.55 + 0.45 * t);
    }
    aPos.needsUpdate = aCol.needsUpdate = aSiz.needsUpdate = true;
    if (!any && showT >= showDur) { pts.visible = false; site = null; }
  }

  if (panel && !document.getElementById('fwGrp')) {
    const wrap = document.createElement('div'); wrap.className = 'grp'; wrap.id = 'fwGrp';
    wrap.innerHTML = '<button type="button" class="btn" id="fwBtn" style="width:100%" title="75-second aerial show at the nearest Houston show site (auto at night Dec 20 - Jan 1 and July 4)">Fireworks show</button>';
    panel.appendChild(wrap);
    wrap.querySelector('#fwBtn').addEventListener('click', (e) => { const n = show(); e.currentTarget.textContent = 'Fireworks: ' + n; setTimeout(() => { const b = document.getElementById('fwBtn'); if (b) b.textContent = 'Fireworks show'; }, 6000); });
  }
  return { show, update, sites: SITES.map((s) => s[0]), get active() { return pts.visible; }, get particles() { return alive; }, get site() { return site; } };
}
