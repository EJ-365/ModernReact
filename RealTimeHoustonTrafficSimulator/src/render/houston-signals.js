/**
 * Traffic signal heads at the real OSM highway=traffic_signals stop lines the v2 traffic sim uses:
 * pole on the right kerb, mast arm over the lanes, a 3-aspect head facing approaching drivers.
 * The lit aspect is the live phase the simulated cars obey. Instanced; only near the camera.
 */
import * as THREE from 'three';

const COL = { r: new THREE.Color(1, 0.12, 0.08), y: new THREE.Color(1, 0.72, 0.1), g: new THREE.Color(0.15, 1, 0.55) };
const DY = { r: 0.42, y: 0, g: -0.42 };

export function createHoustonSignals({ parent, traffic, max = 1600, range = 1500, showBelow = 3200 }) {
  /* Lambert — Standard materials were a free FPS tax on hundreds of signal instances */
  const metal = new THREE.MeshLambertMaterial({ color: 0x8a8f94 });
  const housing = new THREE.MeshLambertMaterial({ color: 0x1d1f1a });
  const lampMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 6.4, 5); poleGeo.translate(0, 3.2, 0);
  const armGeo = new THREE.BoxGeometry(0.12, 0.14, 1); armGeo.translate(0, 0, 0.5);
  const headGeo = new THREE.BoxGeometry(0.42, 1.34, 0.32);
  const lampGeo = new THREE.SphereGeometry(0.15, 6, 4);
  const mk = (g, m) => { const o = new THREE.InstancedMesh(g, m, max); o.count = 0; o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; return o; };
  const pole = mk(poleGeo, metal), arm = mk(armGeo, metal), head = mk(headGeo, housing), lamp = mk(lampGeo, lampMat);
  lamp.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const back=mk(new THREE.BoxGeometry(.58,1.55,.045),new THREE.MeshLambertMaterial({color:0xeab441}));
  const root = new THREE.Group(); root.name = 'houston-signals';
  root.add(pole, arm, head, lamp, back); parent.add(root);
  const paint=new THREE.MeshLambertMaterial({color:0xe5e3d9,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const bars=mk(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),paint);
  const zebra=new THREE.InstancedMesh(bars.geometry,paint,max*8);
  zebra.frustumCulled=false;zebra.count=0;root.add(bars,zebra);
  const d = new THREE.Object3D();
  const stats = { heads: 0 };

  const heads=[pole,arm,head,lamp,back];
  function upload(attribute,count){
    if(!count)return;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count*attribute.itemSize);
    attribute.needsUpdate=true;
  }
  function update(camX, camZ, camDist) {
    root.visible = camDist < showBelow;
    if (!root.visible) return;
    let n = 0,nb=0,nz=0;
    traffic.signalsNear(camX, camZ, range, (px, py, pz, ix, iz, tx, tz, st, hw, control, oneWay) => {
      if(nb<max&&camDist<1300&&(px-camX)**2+(pz-camZ)**2<900**2){
        const span=Math.max(1.4,hw*(oneWay?2:1)-.65);
        const x=px+tz*(.78+span*.5),z=pz-tx*(.78+span*.5);
        d.rotation.set(0,Math.atan2(tx,tz),0);
        d.position.set(x,py+.045,z);d.scale.set(span,1,.43);d.updateMatrix();bars.setMatrixAt(nb++,d.matrix);
        if(st!=='stop'){
          const width=2*hw-1,steps=Math.max(1,Math.floor(width/.96));
          for(let j=0;j<steps&&nz<max*8;j++){
            const u=.9+(j+.5)*width/steps;
            d.position.set(px+tz*u+tx*2.45,py+.048,pz-tx*u+tz*2.45);
            d.scale.set(.46,1,2.55);d.updateMatrix();zebra.setMatrixAt(nz++,d.matrix);
          }
        }
      }
      if(st==='stop')return;
      if (n >= max) return;
      // Move the mast to clear the intersecting road. Keep the signal head
      // over its original lane and leave the stop line in place.
      const L = Math.min(Math.max(2.5, hw * 1.1), 9);
      const hx=px+ix*L,hz=pz+iz*L,hy=py+5.25;
      const paved=globalThis.HTS_LIGHTS2?.onPave;
      let supported=true;
      if(paved){
        let clear=false;
        for(const back of [0,2,4,6,9,12]){
          const x=px-ix*1.8-tx*back,z=pz-iz*1.8-tz*back;
          if(!paved(x,z,py)){px=x;pz=z;clear=true;break}
        }
        if(!clear){
          const x=px+ix*(2*hw+2.5),z=pz+iz*(2*hw+2.5);
          if(!paved(x,z,py)){px=x;pz=z}else supported=false;
        }
      }
      d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
      d.position.set(px, py, pz); if(!supported)d.scale.setScalar(0); d.updateMatrix(); pole.setMatrixAt(n, d.matrix);
      d.position.set(px, py + 6.1, pz); d.rotation.y = Math.atan2(hx-px, hz-pz); d.scale.set(1, 1, Math.hypot(hx-px,hz-pz));if(!supported)d.scale.setScalar(0); d.updateMatrix(); arm.setMatrixAt(n, d.matrix);

      d.position.set(hx, hy, hz); d.rotation.y = Math.atan2(tx, tz); d.scale.set(1, 1, 1); d.updateMatrix(); head.setMatrixAt(n, d.matrix);
      d.position.set(hx+tx*.145,hy,hz+tz*.145);d.updateMatrix();back.setMatrixAt(n,d.matrix);
      d.position.set(hx - tx * 0.17, hy + DY[st], hz - tz * 0.17); d.updateMatrix(); lamp.setMatrixAt(n, d.matrix);
      lamp.setColorAt(n, COL[st]);
      n++;
    },true);
    bars.count=nb;zebra.count=nz;upload(bars.instanceMatrix,nb);upload(zebra.instanceMatrix,nz);
    for (const o of heads) { o.count = n; upload(o.instanceMatrix,n); }
    upload(lamp.instanceColor,n);
    stats.heads = n;
  }
  return { root, update, stats };
}
