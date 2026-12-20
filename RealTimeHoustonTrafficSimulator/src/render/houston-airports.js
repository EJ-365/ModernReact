import {gatePoses,wallPoint,aircraftHeight} from './gates.js';
import {fieldSpots,fieldCandidates} from '../route/airport-parking.js';
import {roofFinish} from './roof-finish.js';
/**
 * Houston airports from OpenStreetMap aeroway data (public/data/houston/airports.json):
 * mown airfield grass, concrete aprons, asphalt taxiways with yellow centrelines, runways with
 * threshold/centreline/edge paint, and extruded terminals + hangars. Everything sits flush on the
 * ground (a few cm apart, polygon-offset) so nothing floats. `inAerodrome` keeps trees/houses out.
 * Terminals get glazed curtain-wall facades, OSM jet bridges are drawn at gates, airliners park at
 * OSM stands next to terminals, and each towered airport gets a proper control tower (OSM position,
 * or a clear spot beside the terminal core when OSM has none).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function ringArr(f) { const out = []; for (let i = 0; i < f.length; i += 2) out.push(new THREE.Vector2(f[i], f[i + 1])); return out; }
function inRing(f, x, z) {
  let c = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function facadeTex(base, glass, mull, ribbed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 128);
  if (ribbed) { x.fillStyle = mull; for (let i = 0; i < 256; i += 8) x.fillRect(i, 0, 3, 128); }
  else {
    const gr = x.createLinearGradient(0, 18, 0, 118); gr.addColorStop(0, glass); gr.addColorStop(1, base);
    x.fillStyle = gr; x.fillRect(0, 16, 256, 104);
    x.fillStyle = mull; for (let i = 0; i < 256; i += 16) x.fillRect(i, 16, 2, 104);
    x.fillStyle="#243946";x.fillRect(0,64,256,6);x.fillStyle="#afb9bc";x.fillRect(0,64,256,1);x.fillStyle=mull; x.fillRect(0, 0, 256, 14);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 24, 1 / 14); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function mat(color, off) {
  return new THREE.MeshLambertMaterial({ color, polygonOffset: true, polygonOffsetFactor: -off, polygonOffsetUnits: -off * 2 });
}

export function createHoustonAirports({ parent, k = 1, offset = 60, url = '/data/houston/airports.json', planeTemplate = null, planeTemplates = null, gaTemplate = null, liveryFor = null, nightMats = null }) {
  const root = new THREE.Group(); root.name = 'houston-airports'; parent.add(root);
  const X = (v) => (v - offset) * k + offset;
  const fields = [];
  const mats = {
    grass: new THREE.MeshLambertMaterial({ color: 0x657849 }), /* original colour; no depth pull: the airport grass sat 'in front of' landside roads and hid them */ apron: mat(0x898984, 2), taxi: mat(0x44474b, 3), runway: mat(0x34373b, 4),
    yellow: mat(0xe2b52a, 5), white: mat(0xd6d4c9, 5), wall: new THREE.MeshLambertMaterial({ color: 0xc9ccd0 }),
    hangar: new THREE.MeshLambertMaterial({ color: 0x9aa0a6 }), glass: new THREE.MeshLambertMaterial({ color: 0x40556a }),
    roof: new THREE.MeshLambertMaterial({ color: 0xbcbfbf,map:roofFinish(30) }), concrete: new THREE.MeshLambertMaterial({ color: 0xd9d5cc }),
    cab: new THREE.MeshLambertMaterial({ color: 0x2f5368, emissive: 0x0d1820 }), dark: new THREE.MeshLambertMaterial({ color: 0x3a3d42 }),
    bridge: new THREE.MeshLambertMaterial({ color: 0xb7bcc2 }), red: new THREE.MeshBasicMaterial({ color: 0xff2a1a }),
  };
  // Meter-scaled slab joints and variable turf without thousands of draw calls.
  for(const key of ['grass','apron','runway','taxi']){
    const turf=key==='grass',slabs=key==='apron';
    const material=mats[key];
    material.customProgramCacheKey=()=> 'field-'+key;
    material.onBeforeCompile=s=>{
      s.vertexShader='varying vec2 fieldXZ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfieldXZ=position.xz;');
      s.fragmentShader='varying vec2 fieldXZ;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 block=floor(fieldXZ/6.);
        float tone=fract(sin(dot(mod(block,128.),vec2(13.21,7.8)))*317.81);
        vec2 joint=abs(fract(fieldXZ/6.)-.5);
        float seam=smoothstep(.478,.499,max(joint.x,joint.y));
        float falloff=1.-smoothstep(.12,1.5,length(fwidth(fieldXZ)));
        diffuseColor.rgb*=${turf?'(.87+.055*sin(fieldXZ.x*.19)+.065*sin(fieldXZ.y*.044+sin(fieldXZ.x*.033)))':slabs?'(1.+falloff*(.12*(tone-.5)-seam*.23))':'(.94+.045*sin(fieldXZ.x*.16+fieldXZ.y*.077))'};
      `);
    };
  }
  mats.facade = new THREE.MeshLambertMaterial({ map: facadeTex('#3b5163', '#6f8aa0', '#d8dde2'), color: 0xffffff });
  mats.hangarSide = new THREE.MeshLambertMaterial({ map: facadeTex('#9ba1a8', '#8a9096', '#aab0b6', true), color: 0xffffff });
  function poly(rings, y, P, I) {
    for (const f of rings) {
      const pts = ringArr(f);
      if (pts.length < 3) continue;
      if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
      const tris = THREE.ShapeUtils.triangulateShape(pts, []), b = P.length / 3;
      for (const p of pts) P.push(X(p.x), y, X(p.y));
      for (const t of tris) I.push(b + t[0], b + t[2], b + t[1]);
    }
  }
  function ribbon(p, w, y, P, I, dash) {
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, L = Math.hypot(dx, dz);
      if (L < 0.5) continue;
      const nx = -dz / L * w / 2, nz = dx / L * w / 2;
      const pieces = dash ? Math.floor(L / (dash[0] + dash[1])) : 1;
      for (let j = 0; j < Math.max(1, pieces); j++) {
        const s0 = dash ? j * (dash[0] + dash[1]) / L : 0, s1 = dash ? Math.min(1, s0 + dash[0] / L) : 1;
        const x0 = ax + dx * s0, z0 = az + dz * s0, x1 = ax + dx * s1, z1 = az + dz * s1, b = P.length / 3;
        P.push(X(x0 - nx), y, X(z0 - nz), X(x0 + nx), y, X(z0 + nz), X(x1 - nx), y, X(z1 - nz), X(x1 + nx), y, X(z1 + nz));
        I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
  }
  function extrude(items, m) {
    const g = [];
    for (const it of items) {
      const pts = ringArr(it.r);
      if (pts.length < 3) continue;
      const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(X(p.x), -X(p.y))));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: Math.max(6, it.h || 12) * k, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      g.push(geo);
      if(m===mats.facade){
        const h=Math.max(6,it.h||12)*k;
        for(const [y,depth,mat] of [[h*.54,h*.22,mats.cab],[h,.55*k,mats.dark]]){
          const band=new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:false});
          band.rotateX(-Math.PI/2);band.translate(0,y,0);
          const trim=new THREE.Mesh(band,mat.clone());
          trim.material.polygonOffset=true;trim.material.polygonOffsetFactor=-2;trim.material.polygonOffsetUnits=-2;
          root.add(trim);
        }
      }
    }
    if (!g.length) return;
    /* ExtrudeGeometry groups: 0 = roof/floor caps, 1 = walls (world-metre UVs, so the facade tiles at real size) */
    for (const geo of g) { const mesh = new THREE.Mesh(geo, [mats.roof, m]); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); }
  }
  function add(P, I, m) {
    if (!I.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; root.add(mesh);
  }
  const nearRing = (r, x, z) => { let b = 1e9; for (let i = 0; i < r.length; i += 2) b = Math.min(b, Math.hypot(r[i] - x, r[i + 1] - z)); return b; };
  function fieldOf(d, x, z) { return d.aerodromes.find((a) => inRing(a.r, x, z)); }
  function facilities(data){
    const boxes=[],pose=new THREE.Object3D();
    const part=(x,y,z,w,h,l,yaw,col)=>{pose.position.set(X(x),y*k,X(z));pose.rotation.set(0,yaw,0);pose.scale.set(w*k,h*k,l*k);pose.updateMatrix();boxes.push([pose.matrix.clone(),col])};
    for(const it of data.hangars){
      const r=it.r,h=Math.max(6,it.h||12);
      let len=0,edge;
      for(let i=2;i<r.length;i+=2){
        const dx=r[i]-r[i-2],dz=r[i+1]-r[i-1],L=Math.hypot(dx,dz);
        if(L>len){len=L;edge=[(r[i]+r[i-2])/2,(r[i+1]+r[i-1])/2,dx/L,dz/L]}
      }
      if(len<14)continue;
      const [x,z,u,v]=edge,sign=inRing(r,x-v*.4,z+u*.4)?-1:1;
      const yaw=Math.atan2(-v,u),w=Math.min(46,len*.76),a=Math.min(11,h*.76);
      const panel=(off,y,t,width,height,color)=>part(x+u*off-sign*v*t,y,z+v*off+sign*u*t,width,height,.12,yaw,color);
      panel(0,a/2+.2,.09,w,a,0x77828b);
      panel(0,a*.75,.17,w,.85,0x334d5d);
      panel(0,a+.4,.21,w+1,.4,0xd6d9d6);
      for(let j=-2;j<=2;j++)panel(j*w/4,a/2+.2,.26,.16,a,0xbfc5c6);
    }
    for(const it of data.terminals){
      const r=it.r,[x0,z0,x1,z1]=ringBox(r),y=Math.max(6,it.h||12)+.56;
      for(let x=x0+8;x<x1;x+=32)for(let z=z0+8;z<z1;z+=31){
        if(!inRing(r,x,z)||wallPoint(r,x,z).d<6)continue;
        part(x,y+.7,z,6,1.4,3.3,0,0xd1d4d5);
        for(const dx of [-1.4,1.4])part(x+dx,y+1.44,z,2.15,.1,2.25,0,0x556068);
      }
    }
    if(!boxes.length)return;
    const batch=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),boxes.length);
    const color=new THREE.Color();
    boxes.forEach(([matrix,tint],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color.setHex(tint))});
    batch.receiveShadow=true;root.add(batch);
  }
  function jetBridges(lines) {
    if (!lines.length) return;
    const tube = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.bridge, lines.length);
    const leg = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 6), mats.dark, lines.length);
    const o = new THREE.Object3D();
    lines.forEach((p, i) => {
      const n = p.length, ax = p[0], az = p[1], bx = p[n - 2], bz = p[n - 1], L = Math.hypot(bx - ax, bz - az) || 1;
      o.position.set(X((ax + bx) / 2), 5 * k, X((az + bz) / 2)); o.rotation.set(0, Math.atan2(bx - ax, bz - az), 0); o.scale.set(3.4 * k, 3 * k, L * k);
      o.updateMatrix(); tube.setMatrixAt(i, o.matrix);
      o.position.set(X(bx - (bx - ax) / L * 3), 1.8 * k, X(bz - (bz - az) / L * 3)); o.rotation.set(0, 0, 0); o.scale.set(k, 3.6 * k, k);
      o.updateMatrix(); leg.setMatrixAt(i, o.matrix);
    });
    tube.castShadow = true; root.add(tube, leg);
  }
  /** airliners at OSM stands near terminals; one instanced draw per livery part */
  const occupied=[];let available=[];
  function parkPlanes(d) {
    if (!planeTemplate || !d.terminals.length) return 0;
    const spots = [];
    for(const {x:px,z:pz,hd,room} of gatePoses(d)){
      if(!d.aprons.some(a=>inRing(a.r,px,pz))||
        d.terminals.some(t=>inRing(t.r,px,pz))||
        d.runways.some(w=>segNear(w.p,px,pz,w.w/2+24)))continue;
      /* real gates are rarely all occupied at once: keep roughly 3 in 5 */
      if (((Math.imul(Math.round(px) | 0, 2246822519) ^ Math.round(pz)) >>> 0) % 5 >= 3) continue;
      const f = fieldOf(d, px, pz);
      occupied.push([px,pz]);
      spots.push([px,pz,hd,f?.iata||'',room]);
    }
    if (!spots.length) return parkGA(d);
    const o = new THREE.Object3D(), col = new THREE.Color();
    const SC = .87;
    /* mixed fleet: IAH gates with room get widebodies (777/787/A350/747/A380), the rest 737s and A320s */
    const groups = {};
    spots.forEach((sp, i) => {
      let ty = '';
      if (planeTemplates) {
        const r2 = (Math.imul(i + 7, 2246822519) >>> 0) / 4294967296;
        let room = 1e9; for (const q of spots) if (q !== sp) room = Math.min(room, Math.hypot(q[0] - sp[0], q[1] - sp[1]));
        ty = sp[3] === 'IAH' && sp[4]>=39 && room >= 80 && r2 < 0.4 ? ['b777', 'b787', 'a350', 'b747', 'b787', 'b777', 'a380'][(r2 * 1000 | 0) % 7]
          : sp[3] === 'HOU' ? (r2 < 0.85 ? 'b737' : 'a320') : (r2 < 0.55 ? 'b737' : 'a320');
        if (!planeTemplates[ty]) ty = '';
      }
      (groups[ty] || (groups[ty] = [])).push(i);
    });
    for (const [ty, idx] of Object.entries(groups)) {
    const tpl = ty ? planeTemplates[ty] : planeTemplate;
    const meshes = bakeFleet(tpl, idx.length);
    idx.forEach((i, li) => {
      const [x, z, hd, iata] = spots[i];
      o.position.set(X(x), aircraftHeight(tpl,SC)*k, X(z)); o.rotation.set(0, hd, 0); o.scale.setScalar(SC * k); o.updateMatrix();
      for (const im of Object.values(meshes)) im.setMatrixAt(li, o.matrix);
      const r = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;
      const cs = iata === 'HOU' ? (r < 0.8 ? 'SWA' : r < 0.9 ? 'DAL' : 'AAL') : iata === 'IAH' ? (r < 0.62 ? 'UAL' : ['AAL', 'DAL', 'SWA', 'SKW', 'UAE', 'BAW', 'DLH', 'AFR', 'KLM', 'QTR', 'AMX', 'VIV', 'FDX', 'ACA'][(r * 1000 | 0) % 14]) : 'SKW';
      const lv = liveryFor ? liveryFor(cs, i) : [0xf4f5f7, 0x9aa2ab, 0x2b5ea8, 0x9aa2ab];
      if (meshes.body) meshes.body.setColorAt(li, col.setHex(lv[0]));
      if (meshes.fin) meshes.fin.setColorAt(li, col.setHex(lv[2]));
    });
    }
    return spots.length + parkGA(d);
  }
  /** template group -> instanced meshes: 0x00ff00 parts = livery body, 0xff00ff = tail, the rest keep their own colours */
  function bakeFleet(tpl, n) {
    const parts = { body: [], fin: [], rest: [] }, c = new THREE.Color();
    tpl.updateMatrixWorld(true);
    tpl.traverse((m) => {
      if (!m.isMesh || !m.material || Array.isArray(m.material) || m.material.isMeshBasicMaterial || m.material.transparent) return;
      const hex = m.material.color ? m.material.color.getHex() : 0x9aa2ab;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.applyMatrix4(m.matrixWorld);
      const key = (hex === 0x00ff00 || ((hex&0xff00ff)===0 && (hex&0xff00)>0x8000)) ? 'body' : hex === 0xff00ff ? 'fin' : 'rest';
      if (key === 'rest') { c.setHex(hex); const cl = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < cl.length; i += 3) { cl[i] = c.r; cl[i + 1] = c.g; cl[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); }
      parts[key].push(g);
    });
    const meshes = {};
    for (const [key, list] of Object.entries(parts)) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(mergeGeometries(list), new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: key === 'rest' }), n);
      for(const geo of list)geo.dispose();
      im.castShadow = true; im.receiveShadow = true; meshes[key] = im; root.add(im);
    }
    return meshes;
  }
  /** light aircraft tied down in rows on general-aviation aprons (not at IAH/HOU airline ramps) */
  function parkGA(d) {
    if (!gaTemplate) return 0;
    const spots = [];
    for (const ap of d.aprons) {
      const f = fieldOf(d, ap.r[0], ap.r[1]);
      if (!f || f.iata === 'IAH' || f.iata === 'HOU') continue;
      const [x0, z0, x1, z1] = ringBox(ap.r);
      /* rows along the apron's long axis */
      const long = x1 - x0 > z1 - z0, hd = long ? 0 : Math.PI / 2;
      let n = 0;
      for (let a = (long ? x0 : z0) + 10; a < (long ? x1 : z1) - 10 && n < 36; a += 15) for (let b = (long ? z0 : x0) + 12; b < (long ? z1 : x1) - 12 && n < 36; b += 26) {
        const x = long ? a : b, z = long ? b : a;
        const h = ((Math.imul(Math.round(x) | 0, 2654435761) ^ Math.imul(Math.round(z) | 0, 40503)) >>> 0) / 4294967296;
        if (h > 0.42 || !inRing(ap.r, x, z) || nearRing(ap.r, x, z) < 9 || d.hangars.some((t) => inRing(t.r, x, z) || nearRing(t.r, x, z) < 10)) continue;
        if (d.taxiways.some((w) => segNear(w.p, x, z, w.w / 2 + 8))) continue;
        occupied.push([x,z]);
        spots.push([x, z, hd + (h < 0.21 ? 0 : Math.PI)]); n++;
      }
    }
    if (!spots.length) return 0;
    const meshes = bakeFleet(gaTemplate, spots.length), o = new THREE.Object3D(), col = new THREE.Color();
    const GA_COLS = [0xf4f5f7, 0xf4f5f7, 0xeceef0, 0xe8e2d0, 0xf4f5f7, 0xd8dde3];
    const GA_TRIM = [0x1d3f7a, 0xb3261e, 0x2b5ea8, 0x1f7a3a, 0x6b6f75, 0xd9861f, 0x1a1a1a];
    spots.forEach(([x, z, hd], i) => {
      /* sit on the gear above the apron slab (fuselage is centred on its axis) */
      o.position.set(X(x), aircraftHeight(gaTemplate,1.15)*k, X(z)); o.rotation.set(0, hd, 0); o.scale.setScalar(1.15 * k); o.updateMatrix();
      for (const im of Object.values(meshes)) im.setMatrixAt(i, o.matrix);
      if (meshes.body) meshes.body.setColorAt(i, col.setHex(GA_COLS[i % GA_COLS.length]));
      if (meshes.fin) meshes.fin.setColorAt(i, col.setHex(GA_TRIM[(i * 7 + 3) % GA_TRIM.length]));
    });
    return spots.length;
  }
  function ringBox(r) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return [x0, z0, x1, z1]; }
  /** concrete shaft + flared base, slanted octagonal glass cab, dark roof, antenna and red obstruction light */
  function tower(x, z, h, rot) {
    const g = new THREE.Group();
    const sh = h - 9;
    const add = (geo, m, y, sx = 1, sz = 1) => { const me = new THREE.Mesh(geo, m); me.position.y = y; me.scale.set(sx, 1, sz); me.castShadow = true; g.add(me); return me; };
    const base = add(new THREE.BoxGeometry(26, 9, 16), mats.concrete, 4.5); base.position.x = 9;
    add(new THREE.CylinderGeometry(2.7, 4.2, sh, 16), mats.concrete, sh / 2);
    for (let i = 0; i < 4; i++) { const rib = add(new THREE.BoxGeometry(0.7, sh * 0.92, 1.4), mats.dark, sh * 0.46); rib.position.x = Math.cos(i * Math.PI / 2) * 3.3; rib.position.z = Math.sin(i * Math.PI / 2) * 3.3; rib.rotation.y = -i * Math.PI / 2; }
    add(new THREE.CylinderGeometry(6.4, 2.9, 3.4, 8), mats.concrete, sh + 1.7);
    add(new THREE.CylinderGeometry(7.4, 6.3, 4.6, 8), mats.cab, sh + 5.7);
    add(new THREE.CylinderGeometry(7.9, 7.6, 0.9, 8), mats.dark, sh + 8.45);
    add(new THREE.CylinderGeometry(7.75, 7.75, 0.35, 8), mats.dark, sh + 3.55);
    add(new THREE.CylinderGeometry(0.12, 0.2, 7, 5), mats.dark, sh + 12.4);
    add(new THREE.SphereGeometry(0.45, 8, 6), mats.red, sh + 16);
    g.position.set(X(x), 0, X(z)); g.rotation.y = rot;
    g.scale.setScalar(k);
    root.add(g);
  }
  function buildTowers(d) {
    const out = [];
    const TALL = { IAH: 85, HOU: 58, EFD: 42 };
    for (const t of d.towers || []) {
      const f = fieldOf(d, t.x, t.z);
      if (out.some((q) => Math.hypot(q.x - t.x, q.z - t.z) < 60)) continue;
      out.push({ x: t.x, z: t.z, h: t.h >= 18 && t.h <= 120 ? t.h : (f && TALL[f.iata]) || 28, iata: f ? f.iata : '' });
    }
    for (const a of d.aerodromes) {
      if (!TALL[a.iata] || out.some((t) => inRing(a.r, t.x, t.z))) continue;
      /* OSM has no tower here: stand it on open ground beside the terminal core, clear of pavement */
      const terms = d.terminals.filter((t) => inRing(a.r, t.r[0], t.r[1]));
      if (!terms.length) continue;
      let cx = 0, cz = 0, n = 0;
      for (const t of terms) for (let i = 0; i < t.r.length; i += 2) { cx += t.r[i]; cz += t.r[i + 1]; n++; }
      cx /= n; cz /= n;
      const clear = (x, z) => inRing(a.r, x, z)
        && !d.aprons.some((p) => inRing(p.r, x, z) || nearRing(p.r, x, z) < 25)
        && !terms.some((t) => inRing(t.r, x, z) || nearRing(t.r, x, z) < 40)
        && !d.taxiways.some((w) => segNear(w.p, x, z, w.w / 2 + 35))
        && !d.runways.some((w) => segNear(w.p, x, z, w.w / 2 + 160));
      let spot = null;
      for (let rr = 120; rr <= 1400 && !spot; rr += 60) for (let q = 0; q < 24 && !spot; q++) { const ang = q / 24 * Math.PI * 2, x = cx + Math.cos(ang) * rr, z = cz + Math.sin(ang) * rr; if (clear(x, z)) spot = [x, z]; }
      if (spot) out.push({ x: spot[0], z: spot[1], h: TALL[a.iata], iata: a.iata });
    }
    for (const t of out) tower(t.x, t.z, t.h, Math.atan2(t.x, t.z));
    return out.length;
  }
  function segNear(p, x, z, r) {
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < r) return true;
    }
    return false;
  }
  /** runway lighting: white edge lights every 60 m, centreline lights every 30 m, green threshold bars at both ends.
   *  Each set is one InstancedMesh whose material joins the app's night-lighting list (bright at night, faint by day). */
  function lightSet(pts, color, rad, y) {
    if (!pts.length) return;
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0 });
    const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(rad, 0), m, pts.length / 2);
    /* opacity 0 by day: skip the draw entirely instead of shading ~35k invisible lamps */
    Object.defineProperty(im, 'visible', { get: () => m.opacity > 0.01, set() {} });
    const o = new THREE.Object3D();
    for (let i = 0; i < pts.length; i += 2) { o.position.set(X(pts[i]), y * k, X(pts[i + 1])); o.updateMatrix(); im.setMatrixAt(i / 2, o.matrix); }
    root.add(im);
    if (nightMats) nightMats.push(m);
  }
  function offsetLine(p, off) {
    const out = [], n = p.length;
    for (let i = 0; i < n; i += 2) {
      const a = Math.max(0, i - 2), b = Math.min(n - 2, i + 2), dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], l = Math.hypot(dx, dz) || 1;
      out.push(p[i] - dz / l * off, p[i + 1] + dx / l * off);
    }
    return out;
  }
  function segDist(p, x, z) {
    let best = 1e9;
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
    }
    return best;
  }
  /** taxiway lighting like the real airfield: blue edge lights every 50 m, green centreline lights every 30 m */
  function taxiLights(tws) {
    const edge = [], cl = [];
    for (const t of tws) {
      const hw = t.w / 2 + 0.8;
      for (let i = 2; i < t.p.length; i += 2) {
        const ax = t.p[i - 2], az = t.p[i - 1], dx = t.p[i] - ax, dz = t.p[i + 1] - az, L = Math.hypot(dx, dz);
        if (L < 1) continue;
        for (let s2 = 0; s2 < L; s2 += 50) for (const sd of [-1, 1]) edge.push(ax + dx * s2 / L - dz / L * hw * sd, az + dz * s2 / L + dx / L * hw * sd);
        for (let s2 = 10; s2 < L; s2 += 30) cl.push(ax + dx * s2 / L, az + dz * s2 / L);
      }
    }
    lightSet(edge, 0x2f6bff, 0.55, 0.6);
    lightSet(cl, 0x3dff6a, 0.4, 0.32);
  }
  /** runway holding positions where a taxiway meets a runway: 2 solid + 2 dashed yellow bars (dashes on the runway side),
   *  a red stop bar across the taxiway and amber runway guard lights at the sides */
  function holdLines(tws, rws, L) {
    const red = [], amber = [];
    for (const t of tws) {
      const p = t.p;
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1];
        for (const r of rws) {
          const lim = r.w / 2 + 45, da = segDist(r.p, ax, az), db = segDist(r.p, bx, bz);
          if ((da > lim) === (db > lim)) continue;
          const f = (da - lim) / ((da - db) || 1), hx = ax + (bx - ax) * f, hz = az + (bz - az) * f;
          let ux = bx - ax, uz = bz - az; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
          if (db > da) { ux = -ux; uz = -uz; } /* u points toward the runway */
          const hw = t.w / 2, nx = -uz, nz = ux;
          [0, 0.6, 1.2, 1.8].forEach((o, q) => {
            const cx = hx + ux * o, cz = hz + uz * o;
            ribbon([cx - nx * hw, cz - nz * hw, cx + nx * hw, cz + nz * hw], 0.3, 0.27 * k, ...L.yellow, q < 2 ? null : [0.9, 0.9]);
          });
          for (let o = -hw + 1; o <= hw - 1 + 0.01; o += 3) red.push(hx - ux * 1.2 + nx * o, hz - uz * 1.2 + nz * o);
          for (const sd of [-1, 1]) amber.push(hx - ux * 1.2 + nx * (hw + 3) * sd, hz - uz * 1.2 + nz * (hw + 3) * sd);
        }
      }
    }
    lightSet(red, 0xff2a1a, 0.45, 0.4);
    lightSet(amber, 0xffb020, 0.6, 0.9);
  }
  /** approach lights (ALSF-style) on the extended centreline of each main runway end: a bar every 30 m out to 720 m with a
   *  wide crossbar at 300 m, plus a PAPI (4 lights, 2 red + 2 white = on slope) beside each touchdown zone */
  function approachLights(rws) {
    const bars = [], red = [], white = [];
    for (const r of rws) {
      if (r.w < 40 || r.p.length < 4) continue;
      const n = r.p.length;
      for (const e of [0, 1]) {
        const i = e ? n - 2 : 0, j = e ? n - 4 : 2, dx = r.p[j] - r.p[i], dz = r.p[j + 1] - r.p[i + 1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, nx = -uz, nz = ux;
        for (let d = 30; d <= 720; d += 30) {
          const cx = r.p[i] - ux * d, cz = r.p[i + 1] - uz * d, half = d === 300 ? 15 : 2.1;
          for (let o = -half; o <= half + 0.01; o += (d === 300 ? 1.5 : 1.05)) bars.push(cx + nx * o, cz + nz * o);
        }
        for (let q = 0; q < 4; q++) { const o = r.w / 2 + 15 + q * 9, cx = r.p[i] + ux * 300 - nx * o, cz = r.p[i + 1] + uz * 300 - nz * o; (q < 2 ? white : red).push(cx, cz); }
      }
    }
    lightSet(bars, 0xfff6e0, 0.8, 1.2);
    lightSet(red, 0xff2a1a, 1.0, 0.9);
    lightSet(white, 0xffffff, 1.0, 0.9);
  }
  function runwayLights(rws) {
    const edge = [], cl = [], thr = [];
    for (const r of rws) {
      const hw = r.w / 2 + 1;
      for (let i = 2; i < r.p.length; i += 2) {
        const ax = r.p[i - 2], az = r.p[i - 1], dx = r.p[i] - ax, dz = r.p[i + 1] - az, L = Math.hypot(dx, dz);
        if (L < 1) continue;
        for (let s = 0; s < L; s += 60) for (const sd of [-1, 1]) edge.push(ax + dx * s / L - dz / L * hw * sd, az + dz * s / L + dx / L * hw * sd);
        for (let s = 15; s < L; s += 30) cl.push(ax + dx * s / L, az + dz * s / L);
      }
      const n = r.p.length;
      for (const e of [0, 1]) {
        const i = e ? n - 2 : 0, j = e ? n - 4 : 2, dx = r.p[j] - r.p[i], dz = r.p[j + 1] - r.p[i + 1], l = Math.hypot(dx, dz) || 1;
        for (let o = -hw; o <= hw + 0.1; o += 3.2) thr.push(r.p[i] - dz / l * o, r.p[i + 1] + dx / l * o);
      }
    }
    const set = lightSet;
    set(edge, 0xfff2d0, 1.1, 0.9);
    set(cl, 0xe8f0ff, 0.7, 0.45);
    set(thr, 0x3dff6a, 1.0, 0.8);
  }
  /** painted runway designators ("17", "35L"…) just past the threshold piano keys, one atlas + one merged mesh */
  function runwayNumbers(rws) {
    const labels = [];
    for (const r of rws) {
      if (!r.ref || r.p.length < 4) continue;
      const parts = String(r.ref).split('/').map((t) => t.trim()).filter(Boolean), n = r.p.length;
      for (const e of [0, 1]) {
        const i = e ? n - 2 : 0, j = e ? n - 4 : 2, dx = r.p[j] - r.p[i], dz = r.p[j + 1] - r.p[i + 1], l = Math.hypot(dx, dz) || 1;
        const ux = dx / l, uz = dz / l, brg = ((Math.atan2(ux, -uz) * 180 / Math.PI) + 360) % 360;
        let best = null, bd = 1e9;
        for (const t of parts) { const m = /^(\d{1,2})([LRC]?)$/.exec(t); if (!m) continue; let d = Math.abs(+m[1] * 10 - brg) % 360; d = Math.min(d, 360 - d); if (d < bd) { bd = d; best = m; } }
        if (!best || bd > 40) continue;
        labels.push({ num: best[1].padStart(2, '0'), side: best[2], x: r.p[i] + ux * 72, z: r.p[i + 1] + uz * 72, ux, uz, w: Math.min(r.w * 0.55, 20) });
      }
    }
    if (!labels.length) return;
    const CW = 128, CH = 192, cols = 16, rows = Math.ceil(labels.length / cols);
    const c = document.createElement('canvas'); c.width = CW * cols; c.height = CH * rows;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const pos = [], uv = [], idx = [];
    labels.forEach((L, q) => {
      const cx = (q % cols) * CW, cy = Math.floor(q / cols) * CH;
      x.font = 'bold 112px Arial, sans-serif'; x.fillText(L.num, cx + CW / 2, cy + (L.side ? 62 : 96));
      if (L.side) { x.font = 'bold 74px Arial, sans-serif'; x.fillText(L.side, cx + CW / 2, cy + 150); }
      const h = L.w * 1.5, rx = -L.uz, rz = L.ux, y = 0.3 * k, b = pos.length / 3;
      const P = (s, t) => pos.push(X(L.x + rx * L.w * s + L.ux * h * t), y, X(L.z + rz * L.w * s + L.uz * h * t));
      P(-0.5, -0.5); P(0.5, -0.5); P(0.5, 0.5); P(-0.5, 0.5);
      const u0 = cx / c.width, u1 = (cx + CW) / c.width, vb = 1 - (cy + CH) / c.height, vt = 1 - cy / c.height;
      uv.push(u0, vb, u1, vb, u1, vt, u0, vt);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.MeshLambertMaterial({ map: tex, emissive: 0x6a6a6a, emissiveMap: tex, transparent: true, alphaTest: 0.35, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
    const me = new THREE.Mesh(geo, m); me.renderOrder = 2; root.add(me);
  }
  /** apron parking spots (OSM apron interiors) for the tour aircraft to taxi to after landing */
  const spots = [];
  function nearestSpot(x, z, maxD = 4500) {
    let best = null, bd = maxD;
    for (const s of spots) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  const ready = fetch(url).then((r) => r.json()).then((d) => {
    const L = {};
    for (const n of ['grass', 'apron', 'taxi', 'runway', 'yellow', 'white']) L[n] = [[], []];
    for (const a of d.aerodromes) {
      /* grass blanket only for real airports: small airparks/heliports (no IATA code) sit inside neighbourhoods and painted them green */
      if (a.iata) poly([a.r], 0.16 * k, ...L.grass);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < a.r.length; i += 2) { x0 = Math.min(x0, a.r[i]); x1 = Math.max(x1, a.r[i]); z0 = Math.min(z0, a.r[i + 1]); z1 = Math.max(z1, a.r[i + 1]); }
      /* only real airports keep their whole fence line clear of houses/trees; airpark neighbourhoods keep their homes */
      if (a.iata) fields.push({ r: a.r, x0, x1, z0, z1 });
    }
    for (const a of d.aprons) poly([a.r], 0.2 * k, ...L.apron);
    for (const a of d.aprons) {
      let cx = 0, cz = 0; const m = a.r.length / 2;
      for (let i = 0; i < a.r.length; i += 2) { cx += a.r[i]; cz += a.r[i + 1]; }
      cx /= m; cz /= m;
      if (!inRing(a.r, cx, cz)) { cx = (cx + a.r[0]) / 2; cz = (cz + a.r[1]) / 2; if (!inRing(a.r, cx, cz)) continue; }
      spots.push({ x: X(cx), z: X(cz) });
    }
    for (const t of d.taxiways) {
      ribbon(t.p, t.w, 0.23 * k, ...L.taxi); ribbon(t.p, 0.45, 0.25 * k, ...L.yellow);
      if (t.w >= 14) for (const sd of [-1, 1]) for (const o of [0, 0.5]) ribbon(offsetLine(t.p, sd * (t.w / 2 - 0.6 - o)), 0.18, 0.25 * k, ...L.yellow);
    }
    holdLines(d.taxiways, d.runways, L);
    for (const t of d.taxiways) {
      const q = t.p.map(X); let cx = 0, cz = 0, r = 0;
      for (let i = 0; i < q.length; i += 2) { cx += q[i]; cz += q[i + 1]; }
      cx /= q.length / 2; cz /= q.length / 2;
      for (let i = 0; i < q.length; i += 2) r = Math.max(r, Math.hypot(q[i] - cx, q[i + 1] - cz));
      twy.push({ p: q, cx, cz, r });
    }
    for (const r of d.runways) {
      ribbon(r.p, r.w, 0.26 * k, ...L.runway);
      ribbon(r.p, 0.9, 0.28 * k, ...L.white, [36, 24]);
      const n = r.p.length, hw = r.w / 2 - 1.5;
      for (const sd of [-1, 1]) {
        const off = [];
        for (let i = 0; i < n; i += 2) {
          const j = Math.min(i + 2, n - 2), i0 = j === i ? i - 2 : i, dx = r.p[j] - r.p[i0], dz = r.p[j + 1] - r.p[i0 + 1], l = Math.hypot(dx, dz) || 1;
          off.push(r.p[i] - dz / l * hw * sd, r.p[i + 1] + dx / l * hw * sd);
        }
        ribbon(off, 0.9, 0.28 * k, ...L.white);
      }
      /* threshold piano keys at both ends */
      for (const e of [0, 1]) {
        const i = e ? n - 2 : 0, j = e ? n - 4 : 2, dx = r.p[j] - r.p[i], dz = r.p[j + 1] - r.p[i + 1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        // Paired aiming blocks and touchdown stripes in the shared paint mesh.
        const span=Math.hypot(r.p[n-2]-r.p[0],r.p[n-1]-r.p[1]);
        if(r.w>=40&&span>1850)for(const side of [-1,1]){
          for(const [d,count] of [[150,3],[305,1],[450,2],[600,2],[750,1],[900,1]]){
            if(d+65>=span/2)continue;
            for(let q=0;q<count;q++){
              const aim=d===305,o=side*(aim?11:9+q*2.2),len=aim?45:22;
              const x=r.p[i]+ux*d-uz*o,z=r.p[i+1]+uz*d+ux*o;
              ribbon([x,z,x+ux*len,z+uz*len],aim?6:1.5,.283*k,...L.white);
            }
          }
        }
        for (let b = -5; b <= 5; b++) {
          if (!b) continue;
          const o = b * r.w / 13, cx = r.p[i] + ux * 8 - uz * o, cz = r.p[i + 1] + uz * 8 + ux * o;
          ribbon([cx, cz, cx + ux * 45, cz + uz * 45], 1.6, 0.28 * k, ...L.white);
        }
      }
    }
    for (const n of Object.keys(L)) add(L[n][0], L[n][1], mats[n]);
    extrude(d.terminals, mats.facade);
    extrude(d.hangars, mats.hangarSide);
    facilities(d);
    jetBridges(d.bridges || []);
    const parked = parkPlanes(d);
    available=fieldSpots(d,occupied);
    const towers = buildTowers(d);
    runwayLights(d.runways);
    taxiLights(d.taxiways);
    approachLights(d.runways);
    runwayNumbers(d.runways);
    return { parked, towers, bridges: (d.bridges || []).length, aerodromes: d.aerodromes.length, runways: d.runways.length, taxiways: d.taxiways.length, terminals: d.terminals.length, hangars: d.hangars.length };
  });
  function inAerodrome(x, z) {
    for (const f of fields) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && inRing(f.r, x, z)) return true;
    return false;
  }
  /* Taxi routing for the tour aircraft over the real OSM taxiway centrelines (world coords).
     Multi-source Dijkstra: every taxiway vertex near the aircraft is an entry (vertices behind it
     cost extra so it doesn't U-turn on the runway); the route ends at the vertex closest to the spot. */
  const twy = [];
  function taxiRoute(x, z, hd, spot, maxR = 5000, wide = false) {
    const nodes = [], adj = [], key = new Map(), ends = [];
    const node = (px, pz) => {
      const kk = Math.round(px / 3) * 100003 + Math.round(pz / 3);
      let i = key.get(kk);
      if (i === undefined) { i = nodes.length / 2; key.set(kk, i); nodes.push(px, pz); adj.push([]); }
      return i;
    };
    const link = (a, b) => {
      if (a === b) return;
      const d = Math.hypot(nodes[2 * a] - nodes[2 * b], nodes[2 * a + 1] - nodes[2 * b + 1]);
      adj[a].push(b, d); adj[b].push(a, d);
    };
    for (const t of twy) {
      if (Math.hypot(t.cx - x, t.cz - z) > maxR + t.r) continue;
      let prev = -1;
      for (let i = 0; i < t.p.length; i += 2) {
        const n = node(t.p[i], t.p[i + 1]);
        if (prev >= 0) link(prev, n);
        if (i === 0 || i === t.p.length - 2) ends.push(n);
        prev = n;
      }
    }
    const N = nodes.length / 2;
    if (N < 2) return null;
    /* loose ends OSM didn't join at a shared node: snap to the nearest other vertex */
    const G = 25, grid = new Map(), gk = (gx, gz) => gx * 100003 + gz;
    for (let i = 0; i < N; i++) {
      const c2 = gk(Math.floor(nodes[2 * i] / G), Math.floor(nodes[2 * i + 1] / G));
      let c = grid.get(c2); if (!c) grid.set(c2, (c = [])); c.push(i);
    }
    for (const e of ends) {
      if (adj[e].length > 2) continue;
      const ex = nodes[2 * e], ez = nodes[2 * e + 1], gx = Math.floor(ex / G), gz = Math.floor(ez / G);
      let best = -1, bd = 18;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(gk(gx + a, gz + b)) || []) {
        if (j === e || adj[e][0] === j) continue;
        const d = Math.hypot(nodes[2 * j] - ex, nodes[2 * j + 1] - ez);
        if (d < bd) { bd = d; best = j; }
      }
      if (best >= 0) link(e, best);
    }
    const sx = Math.sin(hd), sz = Math.cos(hd);
    const g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const heap = [];
    const push = (i, c) => { heap.push([c, i]); let j = heap.length - 1; while (j > 0) { const pj = (j - 1) >> 1; if (heap[pj][0] <= heap[j][0]) break; [heap[pj], heap[j]] = [heap[j], heap[pj]]; j = pj; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let j = 0; for (;;) { const l = 2 * j + 1, r = l + 1; let m = j; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === j) break; [heap[m], heap[j]] = [heap[j], heap[m]]; j = m; } } return top; };
    /* entries: taxiway vertices on/next to the runway ahead (roll along the runway, then turn off at the exit);
       only if none exist fall back to anything within 700 m */
    const entry = new Float64Array(N);
    /* prefer exit taxiways that actually join the runway (vertex within ~35 m of the centreline), so the plane turns
       off onto a taxiway instead of cutting across the grass to one beside the runway */
    const seed = (wide, latMax = 35) => {
      let any = false;
      for (let i = 0; i < N; i++) {
        const dx = nodes[2 * i] - x, dz = nodes[2 * i + 1] - z, along = dx * sx + dz * sz, lat = Math.abs(dx * sz - dz * sx);
        if (wide ? Math.hypot(dx, dz) > 700 : along < -40 || along > 2500 || lat > latMax) continue;
        const c = wide ? Math.hypot(dx, dz) * 1.5 + (along < 0 ? -along * 4 : 0) : Math.max(0, along) + lat * 6;
        if (c < g[i]) { g[i] = c; entry[i] = wide ? 0 : Math.max(0, along); push(i, c); any = true; }
      }
      return any;
    };
    if (!seed(wide) && !wide && !seed(false, 110)) seed(true);
    let goal = -1, bestT = Infinity;
    while (heap.length) {
      const [c, i] = pop();
      if (done[i] || c > g[i]) continue;
      if (c >= bestT) break;
      done[i] = 1;
      const fd = Math.hypot(nodes[2 * i] - spot.x, nodes[2 * i + 1] - spot.z);
      /* finish on the taxi network as close to the stand as possible (the last leg off the network is costly) */
      if (fd < 400 && c + fd * 4 < bestT) { bestT = c + fd * 4; goal = i; }
      const a = adj[i];
      for (let k2 = 0; k2 < a.length; k2 += 2) {
        const j = a[k2], cj = c + a[k2 + 1];
        if (cj < g[j]) { g[j] = cj; prev[j] = i; push(j, cj); }
      }
    }
    if (goal < 0) return wide ? null : taxiRoute(x, z, hd, spot, maxR, true);
    const chain = [];
    for (let i = goal; i >= 0; i = prev[i]) chain.push(i);
    chain.reverse();
    const out = [{ x, z }], ea = entry[chain[0]];
    if (ea > 15) out.push({ x: x + sx * ea, z: z + sz * ea });
    for (const i of chain) {
      const q = { x: nodes[2 * i], z: nodes[2 * i + 1] }, l = out[out.length - 1];
      if (Math.hypot(q.x - l.x, q.z - l.z) > 2) out.push(q);
    }
    out.push({ x: spot.x, z: spot.z });
    return out;
  }
  /* try the closest few parking spots and keep the shortest real taxi route */
  function taxiToPark(x, z, hd, maxD = 3500, airport=null, jet=true) {
    const cand = airport?fieldCandidates(available,x,z,airport,jet):spots.filter((q) => q.x !== undefined).map((q) => [Math.hypot(q.x - x, q.z - z), q]).filter((c) => c[0] < maxD).sort((a, b) => a[0] - b[0]).slice(0, 5);
    let best = null;
    for (const [, q] of cand) {
      const r = taxiRoute(x, z, hd, q); if (!r) continue;
      let len = 0; for (let i = 1; i < r.length; i++) len += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z);
      const cost=len+(airport&&q.stand!==jet?8000:0);
      if (!best || cost < best.cost) best = { spot: q, route: r, len, cost };
    }
    if(airport)return best;
    return best || (cand.length ? { spot: cand[0][1], route: null, len: cand[0][0] } : null);
  }
  /* follow-the-greens lane drawn over the taxiways for the route in use (one unlit mesh, glows at night) */
  let lane = null;
  const laneMat = new THREE.MeshBasicMaterial({ color: 0xf2c230, transparent: true, opacity: 0.95, /* real taxiway paint: yellow centreline, no green wash */ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -14 });
  function clearTaxiLane() {
    if (!lane) return;
    root.remove(lane); lane.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); lane = null;
  }
  /* taxi route as a lit lane: a tinted strip the width of a taxiway, solid green centreline ("follow the greens") and yellow edge lines */
  const laneBedMat = new THREE.MeshBasicMaterial({ color: 0x3a3d42, transparent: true, opacity: 0.0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
  const laneEdgeMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -14 });
  function offsetLine(flat, d) {
    const out = [];
    for (let i = 0; i < flat.length; i += 2) {
      const a = Math.max(0, i - 2), b = Math.min(flat.length - 2, i + 2);
      let dx = flat[b] - flat[a], dz = flat[b + 1] - flat[a + 1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      out.push(flat[i] - dz * d, flat[i + 1] + dx * d);
    }
    return out;
  }
  function showTaxiLane(path) {
    clearTaxiLane();
    if (!path || path.length < 2) return;
    const inv = (v) => (v - offset) / k + offset, flat = [];
    for (const q of path) flat.push(inv(q.x), inv(q.z));
    const mk = (pts, w, y, mat, dash, ro) => {
      const P = [], I = []; ribbon(pts, w, y, P, I, dash);
      if (!I.length) return null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I);
      const m = new THREE.Mesh(geo, mat); m.renderOrder = ro; return m;
    };
    const g = new THREE.Group(); g.name = 'taxi-lane';
    const bed = mk(flat, 14, 0.26 * k, laneBedMat, null, 1); if (bed) g.add(bed);
    for (const sd of [-6.6, 6.6]) { const e = mk(offsetLine(flat, sd), 0.45, 0.28 * k, laneEdgeMat, null, 2); if (e) g.add(e); }
    const c = mk(flat, 0.9, 0.3 * k, laneMat, null, 3); if (c) g.add(c);
    if (!g.children.length) return;
    lane = g; root.add(lane);
  }
  return { root, ready, inAerodrome, nearestSpot, taxiRoute, taxiToPark, showTaxiLane, clearTaxiLane };
}
