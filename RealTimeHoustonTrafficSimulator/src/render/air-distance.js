import * as THREE from 'three';

// Bake the actual airframe's large painted surfaces into one mesh for distant views.
// Omit lights, pick volumes, landing gear and cabin trim below screen resolution.
export function fitCruiseModel(root){
  const parts=root.children.slice(),pos=[],rgb=[],v=new THREE.Vector3();
  root.updateMatrixWorld(true);
  const local=root.matrixWorld.clone().invert(),mat=new THREE.Matrix4();
  root.traverse(o=>{
    if(!o.isMesh||!o.visible||o.isInstancedMesh||o.userData.flightPick)return;
    const g=o.geometry,m=o.material;
    if(!m?.color||!m.visible||m.transparent||!g?.attributes?.position)return;
    if(!g.boundingSphere)g.computeBoundingSphere();
    if(g.boundingSphere.radius<.67)return;
    mat.multiplyMatrices(local,o.matrixWorld);
    const p=g.attributes.position,ix=g.index;
    for(let i=0;i<(ix||p).count;i++){
      v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(mat);
      pos.push(v.x,v.y,v.z);rgb.push(m.color.r,m.color.g,m.color.b);
    }
  });
  if(pos.length<90)return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.computeVertexNormals();
  const cruise=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,fog:false,side:THREE.DoubleSide}));
  cruise.visible=false;root.add(cruise);
  const saved=new Map();
  const lamps=new Set([root.userData.beacon,root.userData.strobe,...(root.userData.nav||[]).map(([m])=>m)].filter(Boolean));
  root.userData.cruiseLamps=parts.filter(o=>lamps.has(o.material));
  root.userData.setDistance=far=>{
    if(far===cruise.visible)return;
    for(const o of parts){
      if(far){saved.set(o,o.visible);o.visible=false}
      else o.visible=saved.get(o);
    }
    root.userData.distant=far;
    cruise.visible=far;
  };
}

// Distant models hide the individual sprites. Submit the visible lamps as one
// depth-tested point cloud, preserving each aircraft's scale and orientation.
export function flightLights(scene,map,capacity=8192){
  const geometry=new THREE.BufferGeometry();
  const attr=()=>new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  const xyz=attr(),rgb=attr(),v=new THREE.Vector3();
  geometry.setAttribute('position',xyz);geometry.setAttribute('color',rgb);
  const cloud=new THREE.Points(geometry,new THREE.PointsMaterial({
    map,vertexColors:true,size:6,sizeAttenuation:false,transparent:true,
    depthWrite:false,fog:false,blending:THREE.AdditiveBlending,toneMapped:false
  }));
  cloud.visible=false;cloud.frustumCulled=false;cloud.raycast=()=>{};
  scene.add(cloud);
  let n=0;
  function add(plane,night){
    if(!plane.visible||!plane.userData.distant||night<.02)return;
    plane.updateMatrix();
    for(const lamp of plane.userData.cruiseLamps){
      const m=lamp.material;
      if(m.opacity<.08||n>=capacity)continue;
      v.copy(lamp.position).applyMatrix4(plane.matrix);
      const brightness=night*m.opacity;
      xyz.setXYZ(n,v.x,v.y,v.z);
      rgb.setXYZ(n++,m.color.r*brightness,m.color.g*brightness,m.color.b*brightness);
    }
  }
  function flush(){
    cloud.visible=n>0;geometry.setDrawRange(0,n);
    if(n)for(const a of [xyz,rgb]){
      a.clearUpdateRanges();a.addUpdateRange(0,n*3);a.needsUpdate=true;
    }
    n=0;
  }
  return {add,flush,cloud};
}
