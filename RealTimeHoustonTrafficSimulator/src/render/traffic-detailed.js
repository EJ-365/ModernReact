import {flashing} from './indicators.js';
import {roll,tyreMaterial,prepareTyres} from './rolling.js';
/* Every car/truck/bus in traffic drawn with its detailed model, instanced: each type's model is merged per material
   once, so all traffic costs one draw call per (type, material) regardless of how many vehicles are on screen. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const tones=[0x653922,0x875136,0xa66b47,0xc28a63,0xe0aa81,0xf1c4a1];
const drivers=new WeakMap();let nextDriver=0;
function complexion(car){
 if(!car||typeof car!=='object')return tones[2];
 if(!drivers.has(car))drivers.set(car,tones[nextDriver++%tones.length]);
 return drivers.get(car);
}
const SLOT = { occupant:7, paint: 1, paint2: 2, head: 3, tail: 4, glowH: 5, glowT: 6 };
const lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
let _glowTex = null;
function glowMat() {
  if (!_glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    _glowTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: _glowTex, opacity:.38, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide });
}

export function createDetailedTraffic(scene, defs) {
  const sets = {},rubber=tyreMaterial();
  // One batch for every nearby active signal, including buses and trucks.
  const amber=new THREE.InstancedMesh(new THREE.BoxGeometry(.17,.126,.078),new THREE.MeshBasicMaterial({color:0xffa013,toneMapped:false}),1024);
  amber.name='Lane indicators';amber.frustumCulled=false;amber.userData.noCull=true;amber.count=0;
  amber.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(amber);
  const pose=new THREE.Matrix4();let now=0;
  for (const [style, { build, cap }] of Object.entries(defs)) {
    let radius,spin;const lamps={};
    const model = build();
    model.updateMatrixWorld(true);
    const groups = new Map(), ud = model.userData, add = (key, g) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(g); };
    model.traverse((o) => {
      if (!o.isMesh || !o.visible || o.userData.staticRim) return;
      const m = o.material;
      const key = m.userData.occupant?'occupant':m === ud.paint ? 'paint' : m === ud.paint2 ? 'paint2' : m === ud.lampHead ? 'head' : m === ud.lampTail ? 'tail' : m;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.applyMatrix4(o.matrixWorld);
      if(o.userData.axles){
        radius=o.userData.axles[0][0];
        prepareTyres(g,o.userData.axles);add(rubber,g);return;
      }
      add(key, g);
      if (key === 'head' || key === 'tail') {
        /* soft glow card just in front of each lamp lens, facing out of the car; brightness is set per vehicle */
        g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), fr = key === 'head';
        const edge=Math.max(Math.abs(bb.min.x),Math.abs(bb.max.x));
        if(!lamps[key]||edge>lamps[key].x)lamps[key]={x:Math.max(.14,edge-.064),y:c.y,z:fr?bb.max.z+.035:bb.min.z-.035};
        const w = Math.max(0.5, (bb.max.x - bb.min.x) * 3.2), h = Math.max(0.42, (bb.max.y - bb.min.y) * 4.5);
        const q = new THREE.PlaneGeometry(w, h).toNonIndexed(); q.deleteAttribute('uv');
        if (!fr) q.rotateY(Math.PI);
        q.translate(c.x, c.y, fr ? bb.max.z + 0.03 : bb.min.z - 0.03);
        const qu = new THREE.PlaneGeometry(1, 1).toNonIndexed().getAttribute('uv');
        q.setAttribute('uv', qu.clone());
        add(fr ? 'glowH' : 'glowT', q);
      }
    });
    const box = new THREE.Box3().setFromObject(model);
    const meshes = [];
    for (const [key, list] of groups) {
      const glow = key === 'glowH' || key === 'glowT';
      if (!glow && key!==rubber) for (const g of list) if (g.getAttribute('uv')) g.deleteAttribute('uv');
      const geo = mergeGeometries(list);
      if(key===rubber){
        spin=new THREE.InstancedBufferAttribute(new Float32Array(cap*2),2).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('wheelCS',spin);
      }
      const slot = SLOT[key] || 0;
      const mat = slot===7?new THREE.MeshStandardMaterial({color:0xffffff,roughness:.84}):slot === 1 || slot === 2 ? new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.26, roughness: 0.47 })
        : slot === 3 || slot === 4 ? lensMat : glow ? glowMat() : key;
      const im = new THREE.InstancedMesh(geo, mat, cap);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; im.count = 0;
      if (slot) { im.setColorAt(0, new THREE.Color(0xffffff)); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      if (glow) im.renderOrder = 3;
      im.userData.slot = slot;
      scene.add(im); meshes.push(im);
    }
    // A soft footprint under the chassis also works when real-time shadows are off.
    const size=box.getSize(new THREE.Vector3()),centre=box.getCenter(new THREE.Vector3());
    const pad=new THREE.PlaneGeometry(size.x*1.48,size.z*1.32);
    pad.rotateX(-Math.PI/2);pad.translate(centre.x,box.min.y+.038,centre.z);
    const shade=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,color:0x120f0b,opacity:.55,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    shade.onBeforeCompile=s=>{
      s.vertexShader='varying vec2 footprint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfootprint=abs(uv*2.-1.);');
      s.fragmentShader='varying vec2 footprint;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
        'diffuseColor.a*=1.-smoothstep(.34,1.,length(footprint*footprint));\n#include <opaque_fragment>');
    };
    const contact=new THREE.InstancedMesh(pad,shade,cap);
    contact.instanceMatrix.setUsage(THREE.DynamicDrawUsage);contact.frustumCulled=false;contact.count=0;
    scene.add(contact);meshes.push(contact);
    sets[style] = { meshes, cap, spin, radius, lamps, n: 0, top: box.max.y };
  }
  const _c = new THREE.Color();
  return {
    sets,
    begin() { now=performance.now();amber.count=0;for (const k in sets) sets[k].n = 0; },
    /* returns false when that type is full (the caller then keeps the simple instanced body).
       L = lamp colours {h: head lens, t: tail lens, hg: head glow, tg: tail glow}; black glow = off */
    add(style, matrix, col, col2, L, vehicle, scale=1) {
      const s = sets[style];
      if (!s || s.n >= s.cap) return false;
      const i = s.n++;
      const side=flashing(vehicle,now);
      if(side&&amber.count<1022)for(const key of ['head','tail']){
        const lamp=s.lamps[key];if(!lamp)continue;
        pose.makeTranslation(side*lamp.x,lamp.y,lamp.z).premultiply(matrix);
        amber.setMatrixAt(amber.count++,pose);
      }
      if(s.spin){
        const angle=vehicle?roll(vehicle,vehicle._px,vehicle._pz,vehicle._hd,s.radius*scale):0;
        s.spin.setXY(i,Math.cos(angle),Math.sin(angle));
      }
      for (const im of s.meshes) {
        im.setMatrixAt(i, matrix);
        const k = im.userData.slot;
        if (!k) continue;
        const hex = k===7?complexion(vehicle):k === 1 ? col : k === 2 ? (col2 != null ? col2 : col) : !L ? 0 : k === 3 ? L.h : k === 4 ? L.t : k === 5 ? L.hg : L.tg;
        im.setColorAt(i, _c.setHex(hex));
      }
      return true;
    },
    end() {
      if(amber.count){
        amber.instanceMatrix.clearUpdateRanges();amber.instanceMatrix.addUpdateRange(0,amber.count*16);
        amber.instanceMatrix.needsUpdate=true;
      }
      for (const k in sets) {
        const s = sets[k];
        if(s.spin&&s.n){s.spin.clearUpdateRanges();s.spin.addUpdateRange(0,s.n*2);s.spin.needsUpdate=true}
        for (const im of s.meshes) {
          im.count = s.n;
          if (!s.n) continue;
          im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, s.n * 16); im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) { im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, s.n * 3); im.instanceColor.needsUpdate = true; }
        }
      }
    },
    stats() { const o = {}; for (const k in sets) o[k] = sets[k].n; return o; },
  };
}
