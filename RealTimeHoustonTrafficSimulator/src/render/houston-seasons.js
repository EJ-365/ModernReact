import * as THREE from 'three';

/* Real-time Houston seasons (experimental). Houston is humid-subtropical: live oaks, magnolias and loblolly pines stay green
   all year, so only about a third of the canopy changes. Chinese tallow turns red, bald cypress rust, sweetgum and red maple
   red-orange, pecan and cedar elm yellow. Colour starts mid-November, peaks early-to-mid December, the leaves drop through
   January. St. Augustine lawns go dormant tan after the first freezes (Jan–Feb), green up in March, and parch a little
   in the August–September heat. Snow only appears when the live weather code reports it (Houston gets snow every few years). */
const DECID = 0.28;
const SNOW = new Set([71, 73, 75, 77, 85, 86]);

function dayOfYearChicago(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(d);
  const g = (t) => +p.find((x) => x.type === t).value;
  const y = g('year'), m = g('month'), day = g('day');
  return Math.round((Date.UTC(y, m - 1, day) - Date.UTC(y, 0, 1)) / 864e5) + 1;
}
const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));

export function houstonSeason(doy, wcode) {
  /* fall colour: Nov 10 (314) → peak Dec 1–20 (335–354) → leaves gone by ~Jan 25 (25) */
  const d = doy < 76 ? doy + 365 : doy;
  const fall = d >= 314 ? Math.min(ramp(d, 314, 335), 1 - ramp(d, 362, 390)) : 0;
  const bare = d >= 354 ? Math.min(ramp(d, 354, 380), 1 - ramp(d, 410, 430)) : 0; /* Dec 20 → Feb 15–Mar 5 */
  const dormant = d >= 345 ? Math.min(ramp(d, 345, 375), 1 - ramp(d, 420, 440)) : 0; /* lawns tan Jan–Feb */
  const spring = doy >= 50 && doy <= 130 ? Math.min(ramp(doy, 50, 75), 1 - ramp(doy, 110, 130)) : 0; /* fresh flush Mar–Apr */
  const parched = doy >= 205 && doy <= 280 ? Math.min(ramp(doy, 205, 235), 1 - ramp(doy, 260, 280)) : 0; /* Aug–Sep */
  const snow = SNOW.has(+wcode) ? 1 : 0;
  const name = snow ? 'Snow (rare in Houston)' : fall > 0.5 ? 'Late fall — fall colour' : bare > 0.5 ? 'Winter — bare branches, dormant lawns'
    : spring > 0.5 ? 'Spring — fresh green' : parched > 0.5 ? 'Late summer — heat-dry lawns' : (doy > 130 && doy < 300 ? 'Summer — deep green' : 'Fall');
  return { fall, bare, dormant, spring, parched, snow, name };
}

const MODE_DOY = { spring: 92, summer: 185, fall: 338, winter: 22, snow: 22 };
export const SEASON_MODES = ['live', 'spring', 'summer', 'fall', 'winter', 'snow'];

export function createHoustonSeasons({ crownMat, landMat, getWcode = () => null }) {
  let mode = 'live';
  try { const m = localStorage.getItem('hts.season'); if (SEASON_MODES.includes(m)) mode = m; } catch (e) { /* private mode */ }
  const U = { uFall: { value: 0 }, uBare: { value: 0 }, uSpring: { value: 0 }, uSnow: { value: 0 } };
  for(const material of [].concat(crownMat||[])){
    const crownMat=material;
    const prev = crownMat.onBeforeCompile, prevKey = crownMat.customProgramCacheKey ? crownMat.customProgramCacheKey.bind(crownMat) : null;
    crownMat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(crownMat, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSeasH;\nattribute float aEver;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vSeasH = aEver > 0.5 ? 0.99 : fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); /* loblolly pines stay green */
#else
  vSeasH = 0.99;
#endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vSeasH; uniform float uFall, uBare, uSpring, uSnow;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{
  float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  if (vSeasH < ${DECID.toFixed(2)}) {
    float k = vSeasH / ${DECID.toFixed(2)};
    vec3 fc = k < 0.3 ? vec3(0.72, 0.2, 0.1) : k < 0.55 ? vec3(0.66, 0.33, 0.12) : k < 0.8 ? vec3(0.82, 0.6, 0.16) : vec3(0.55, 0.38, 0.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, fc * (0.55 + lum * 1.6), uFall*.38);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.3, 0.24) * (0.6 + lum), uBare * 0.22);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.02, 1.12, 0.86), uSpring);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), uSnow * 0.45);
}`);
    };
    crownMat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|seasons';
    crownMat.needsUpdate = true;
  }
  const _c = new THREE.Color();
  let state = null;
  function update() {
    state = houstonSeason(mode === 'live' ? dayOfYearChicago() : MODE_DOY[mode], mode === 'snow' ? 73 : mode === 'live' ? getWcode() : null);
    if (mode !== 'live') state.name += ' (preview)';
    U.uFall.value = state.fall; U.uBare.value = state.bare; U.uSpring.value = state.spring; U.uSnow.value = state.snow;
    if (landMat) {
      _c.setRGB(1, 1, 1);
      _c.lerp(new THREE.Color(1.12, 0.98, 0.72), state.dormant * 0.55);
      _c.lerp(new THREE.Color(1.04, 1.0, 0.8), state.parched * 0.4);
      _c.lerp(new THREE.Color(0.96, 1.06, 0.92), state.spring * 0.5);
      _c.lerp(new THREE.Color(1.5, 1.55, 1.6), state.snow * 0.6);
      landMat.color.copy(_c);
    }
    return state;
  }
  update();
  const iv = setInterval(update, 10 * 60 * 1000);
  function setMode(m) { if (!SEASON_MODES.includes(m)) return; mode = m; try { localStorage.setItem('hts.season', m); } catch (e) { /* ignore */ } update(); }
  return { update, setMode, get mode() { return mode; }, get state() { return state; }, uniforms: U, dispose() { clearInterval(iv); } };
}
