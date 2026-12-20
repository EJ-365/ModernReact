import {rainBatch} from './engine/runtime.js';
/**
 * Hyper-realistic Houston rain — wind-slanted streaks, pavement splashes,
 * underpass puddles, visibility fog, wet asphalt. Wired from app.html.
 */

export function createRainSystem(deps) {
  const {
    THREE,
    scene,
    roadMats,
    getUnderpasses,
    rand,
    lerp,
    clamp,
    getLiveWx,
    getWxBlend,
    getCam,
  } = deps;

  const RAIN_N = deps.eco?3400:6200;
  const SPLASH_N = deps.eco?32:72;
  const PUDDLE_N = 24;

  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RAIN_N * 2 * 3);
  const rainDrop = new Float32Array(RAIN_N * 3);
  for (let i = 0; i < RAIN_N; i++) {
    rainDrop[i * 3] = (rand() - 0.5) * 1500;
    rainDrop[i * 3 + 1] = rand() * 620;
    rainDrop[i * 3 + 2] = (rand() - 0.5) * 1500;
  }
  const tint=new Float32Array(RAIN_N*8);
  for(let i=0;i<RAIN_N;i++){
    const a=.45+.5*((i*137)%257)/257;
    tint.set([1,1,1,a, .8,.9,1,.035],8*i);
  }
  rainGeo.setAttribute('color',new THREE.BufferAttribute(tint,4));
  rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3).setUsage(THREE.DynamicDrawUsage));
  const rain = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({
      color: 0xddeaf4,vertexColors:true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    }),
  );
  rain.frustumCulled=false;rain.visible=false;scene.add(rain);

  const splashTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(200,230,255,.03)');
    g.addColorStop(.64,'rgba(175,210,240,.04)');g.addColorStop(.78,'rgba(208,227,241,.75)');
    g.addColorStop(1, 'rgba(140,180,220,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  const splashGeo = new THREE.PlaneGeometry(1, 1);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    map: splashTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.NormalBlending,
    fog: true,
  });
  const splashes = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_N);
  splashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splashes.count = 0;
  splashes.frustumCulled=false;scene.add(splashes);

  const dummy = new THREE.Object3D();
  const splashLife = new Float32Array(SPLASH_N);
  const splashPos = new Float32Array(SPLASH_N * 3);
  const splashScale = new Float32Array(SPLASH_N);
  for (let i = 0; i < SPLASH_N; i++) splashLife[i] = 0;

  const puddleGrp = new THREE.Group();
  scene.add(puddleGrp);
  const puddleMeshes = [];
  let puddlesBuilt = false;

  let cumRain = 0;
  let wetLevel = 0;
  let dryTimer = 0;

  function buildPuddles() {
    if (puddlesBuilt) return;
    const ups = (getUnderpasses && getUnderpasses()) || [];
    const picks = ups.slice(0, PUDDLE_N);
    for (const up of picks) {
      const r = 9 + rand() * 14;
      const geo = new THREE.CircleGeometry(r, 20);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshLambertMaterial({
        color: 0x1a2228,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        emissive: 0x0a1824,
        emissiveIntensity: 0,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(0, 0, 0);
      m.userData.offX = up.x;
      m.userData.offZ = up.z;
      m.userData.baseY = (up.py != null ? up.py : 0.52) + 0.04;
      puddleGrp.add(m);
      puddleMeshes.push(m);
    }
    puddlesBuilt = true;
  }

  function spawnSplash(x, z, intensity) {
    let slot = -1;
    let oldest = 1e9;
    for (let i = 0; i < SPLASH_N; i++) {
      if (splashLife[i] <= 0) {
        slot = i;
        break;
      }
      if (splashLife[i] < oldest) {
        oldest = splashLife[i];
        slot = i;
      }
    }
    if (slot < 0) return;
    const sz = lerp(.12, .38, intensity) * (0.7 + rand() * 0.6);
    splashPos[slot * 3] = x;
    splashPos[slot * 3 + 1] = 0.43;
    splashPos[slot * 3 + 2] = z;
    splashScale[slot] = sz;
    splashLife[slot] = lerp(0.14, 0.32, intensity);
  }

  function applyWetRoadMaterials(wet, nightF) {
    if (!roadMats) return;
    for (const m of roadMats) {
      if (!m.userData._baseEm) m.userData._baseEm = m.emissive ? m.emissive.getHex() : 0x232529;
      if (!m.userData._baseEmI) m.userData._baseEmI = m.emissiveIntensity || 0;
      const w = clamp(wet, 0, 1);
      m.userData._wetBusy = w > 0.08;
      m.color.setScalar(1 - 0.32 * w);
      if (m.emissive) {
        m.emissive.setHex(w > 0.12 ? 0x141c24 : m.userData._baseEm);
        /* Cap wet emissive — was flaring / glittering asphalt at night */
        m.emissiveIntensity = m.userData._baseEmI + w * 0.16 + nightF * w * 0.06;
      }
    }
  }

  function applyVisibilityFog(sceneFog, wxBlend, liveWx, baseFar, nightF, rainF) {
    const visMi = liveWx && liveWx.vis != null ? liveWx.vis : 10;
    const visK = clamp(visMi / 10, 0.28, 1);
    const murk = visMi < 3 ? clamp((3 - visMi) / 3, 0, 0.55) : 0;
    const far =
      baseFar *
      lerp(1, 0.71, rainF*rainF) *
      visK *
      (1 - murk * 0.45) *
      lerp(1, 0.88, nightF);
    sceneFog.far = lerp(sceneFog.far, far, 0.06);
    sceneFog.near = sceneFog.far * lerp(0.08, 0.1, nightF);
  }

  let clock=0;
  const loop=(v,length)=>v-Math.floor(v/length)*length;
  function update(dt, nightF, wxBlend, rainWindX, rainWindZ, liveWx) {
    buildPuddles();
    const cam = getCam();
    const eye=deps.getEye?.()||cam?.target;
    // The card, forecast and manual presets all feed this single smoothed value.
    const rainF=clamp(wxBlend?.rain||0,0,1);
    const precip=rainF*5;
    const active=rainF>.025;
    if (active) {
      cumRain = clamp(cumRain + dt * (0.12 + precip * 0.1), 0, 120);
      wetLevel = clamp(wetLevel + dt * (0.18 + rainF * 0.65), 0, 1);
      dryTimer = 0;
    } else {
      dryTimer += dt;
      if(dryTimer>2){wetLevel=clamp(wetLevel-dt/80,0,1);cumRain=Math.max(0,cumRain-dt*1.5)}
    }

    const wet = clamp(wetLevel * lerp(1, 1.25, rainF), 0, 1);
    if (Math.abs(wet - (applyWetRoadMaterials._last ?? -1)) > .012 || (wet===0&&applyWetRoadMaterials._last!==0)) {
      applyWetRoadMaterials(wet, nightF);
      applyWetRoadMaterials._last = wet;
    }

    // Continuous, camera-local rain volume. Keep drops in world space when the
    // viewer moves. Only wrap particles crossing the far boundary.
    const height=Math.max(0,eye?.y||0);
    const fade=1-THREE.MathUtils.smoothstep(height,1050,2000);
    rain.visible=!!(active&&eye&&fade>0);
    rain.material.opacity=rain.visible?(.32+.5*rainF)*fade*(1-nightF*.16):0;
    const count=rain.visible?Math.floor(RAIN_N*(.065+.935*rainF)*fade):0;
    rainGeo.setDrawRange(0,count*2);
    if(count){
      clock+=dt;
      const p=rainGeo.attributes.position;
      const gust=1+.16*Math.sin(clock*.83)+.07*Math.sin(clock*2.17);
      const windX=rainWindX*gust,windZ=rainWindZ*gust;
      const reach=30+Math.min(80,height*.24);
      const burst=1+rainF*(.07*Math.sin(clock*1.46)+.045*Math.sin(clock*2.34));
      if(!rainBatch(rainDrop,p.array,count,eye,height,dt,rainF,windX,windZ,reach,burst,rand,spawnSplash))for(let i=0;i<count;i++){
        const j=i*3,weight=.6+((i*83)%211)/352;
        // Interleave near droplets with a more distant curtain in the same draw.
        const span=i%4===0?reach*.53:reach;
        const floor=Math.max(.4,height-span*.45),depth=span*.88;
        const speed=(4.1+rainF*5.4)*weight*burst;
        const fall=speed*dt,oldY=rainDrop[j+1];
        const x=eye.x+loop(rainDrop[j]+windX*fall-eye.x+span*.5,span)-span*.5;
        const z=eye.z+loop(rainDrop[j+2]+windZ*fall-eye.z+span*.5,span)-span*.5;
        const y=floor+loop(oldY-fall-floor,depth);
        if(floor===.4&&oldY>=floor&&oldY-fall<floor&&rand()<rainF*.55)spawnSplash(x,z,rainF);
        rainDrop[j]=x;rainDrop[j+1]=y;rainDrop[j+2]=z;
        const len=speed*(.036+.036*rainF)*Math.min(3,Math.max(.78,span/28));
        p.setXYZ(i*2,x,y,z);
        p.setXYZ(i*2+1,x-windX*len,y+len,z-windZ*len);
      }
      p.clearUpdateRanges();p.addUpdateRange(0,count*6);p.needsUpdate=true;
    }

    let splashCount = 0;
    for (let i = 0; i < SPLASH_N; i++) {
      if (splashLife[i] <= 0) continue;
      splashLife[i] -= dt;
      if(splashLife[i]<=0)continue;
      const life = splashLife[i];
      const grow = 1 + (0.28 - life) * 3.5;
      dummy.position.set(
        splashPos[i * 3],
        splashPos[i * 3 + 1] + (0.28 - life) * 0.15,
        splashPos[i * 3 + 2],
      );
      const s = splashScale[i] * grow;
      dummy.scale.set(s,1,s);
      dummy.updateMatrix();
      splashes.setMatrixAt(splashCount++, dummy.matrix);
    }
    splashes.count = splashCount;
    splashes.instanceMatrix.needsUpdate = splashCount > 0;
    splashMat.opacity = rainF > 0.05 ? lerp(.13,.56,rainF) : 0;

    const puddleWet = clamp(cumRain / 45, 0, 1) * wet;
    for (const m of puddleMeshes) {
      m.material.opacity = puddleWet * lerp(0.12, 0.42, rainF);
      m.material.emissiveIntensity = puddleWet * lerp(0.05, 0.35, rainF);
      m.scale.setScalar(0.85 + puddleWet * 0.35);
    }
    puddleGrp.visible = puddleWet > 0.02;
    if (cam) {
      for (const m of puddleMeshes) {
        m.position.set(
          m.userData.offX,
          m.userData.baseY,
          m.userData.offZ,
        );
      }
    }
  }

  function updateFog(sceneFog, wxBlend, liveWx, baseFar, nightF) {
    const rainF = clamp(wxBlend?.rain || 0, 0, 1);
    applyVisibilityFog(sceneFog, wxBlend, liveWx, baseFar, nightF, rainF);
  }

  return {
    update,
    updateFog,
    rain,
    getStats: () => ({
      opacity: rain.material.opacity,
      wetLevel,
      cumRain,
      active: rain.material.opacity > 0.02,
    }),
  };
}
