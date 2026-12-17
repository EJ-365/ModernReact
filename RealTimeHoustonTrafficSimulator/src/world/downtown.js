import * as THREE from 'three';

// Prefer clusters of tall structures, not a lone mast on the edge of the map.
export function skyline(buildings) {
  const cells = new Map();
  for (const b of buildings) {
    const key = Math.round(b.cx/600)+','+Math.round(b.cz/600);
    let c = cells.get(key);
    if (!c) cells.set(key,c={score:0,x:0,z:0,peak:0});
    const weight = Math.min(250,b.hM)**2;
    c.score+=weight; c.x+=weight*b.cx; c.z+=weight*b.cz;
    c.peak=Math.max(c.peak,b.hM);
  }
  let best;
  for(const c of cells.values()) if(!best||c.score>best.score) best=c;
  const tx=best?best.x/best.score:0, tz=best?best.z/best.score:0;
  const sights=[];
  for(const b of buildings) {
    if(!b.name||b.hM<12||sights.some(s=>s.name===b.name || Math.hypot(s.tx-b.cx,s.tz-b.cz)<100 && s.h>=b.hM))continue;
    sights.push({name:b.name,h:b.hM,tx:b.cx,tz:b.cz,r:Math.max(460,b.hM*3.3),theta:0.8,phi:1.03});
    sights.sort((a,b)=>b.h-a.h);
    if(sights.length>5)sights.pop();
  }
  return {view:{tx,tz,r:Math.max(1800,(best?.peak||0)*4),theta:0.6,phi:1.18},sights};
}

const left = new Set('london tokyo singapore mumbai delhi sydney melbourne hongkong johannesburg capetown nairobi bangkok'.split(' '));
export function streetFlow(scene,graph,city,view,mobile) {
  const paths=[], limit=mobile?64:160;
  let seed=13;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  // Reservoir sampling avoids sorting the entire road network.
  let seen=0;
  for(const g of graph){
    const p=g.pts;
    if(g.cls>3||p.length<4||Math.abs(p[0]-view.tx)>3200||Math.abs(p[1]-view.tz)>3200)continue;
    let length=0;
    for(let j=2;j<p.length;j+=2)length+=Math.hypot(p[j]-p[j-2],p[j+1]-p[j-1]);
    if(length<85)continue;
    const i=seen<limit?seen:Math.floor(random()*(seen+1)); seen++;
    if(i<limit)paths[i]={g,length};
  }
  if(!paths.length)return ()=>{};
  const cars=new THREE.InstancedMesh(new THREE.BoxGeometry(1.9,1.42,4.6),new THREE.MeshLambertMaterial(),paths.length);
  cars.frustumCulled=false;
  cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors=[0xc5c8cd,0x364654,0xb53c32,0xf1efe9,0x24272d,0x39628a];
  paths.forEach((s,i)=>{
    const p=s.g.pts;
    s.d=random()*s.length; s.speed=(s.g.cls<2?22:10)*(0.85+random()*.25);
    s.cum=new Float32Array(p.length/2);
    for(let j=2;j<p.length;j+=2)s.cum[j/2]=s.cum[j/2-1]+Math.hypot(p[j]-p[j-2],p[j+1]-p[j-1]);
    cars.setColorAt(i,new THREE.Color(colors[i%colors.length]));
  });
  scene.add(cars);
  const m=new THREE.Matrix4();
  const side=left.has(city.id)?-1:1;
  return (dt,cam,night)=>{
    cars.visible=cam.position.y<6000 && Math.abs(cam.position.x-view.tx)<7000 && Math.abs(cam.position.z-view.tz)<7000;
    if(!cars.visible)return;
    cars.material.emissive.setRGB(.11*night,.095*night,.07*night);
    for(let i=0;i<paths.length;i++){
      const s=paths[i],g=s.g,p=g.pts;
      s.d=(s.d+dt*s.speed)%s.length;
      let j=1;
      while(j<s.cum.length-1&&s.cum[j]<=s.d)j++;
      const k=j*2,dx=p[k]-p[k-2],dz=p[k+1]-p[k-1],len=Math.hypot(dx,dz)||1;
      const t=(s.d-s.cum[j-1])/len,off=side*(g.oneway?1.6:g.w*.22)/len;
      m.makeRotationY(Math.atan2(dx,dz));
      m.setPosition(p[k-2]+dx*t-dz*off,g.y+.76,p[k-1]+dz*t+dx*off);
      cars.setMatrixAt(i,m);
    }
    cars.instanceMatrix.needsUpdate=true;
  };
}
