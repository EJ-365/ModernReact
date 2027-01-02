import * as T from 'three';

// Soft beam projected onto the road, without adding a scene-wide light pass.
export function bikeLight(scene){
 const rig=new T.Group(),canvas=document.createElement('canvas');
 canvas.width=128;canvas.height=256;
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(128,256);
 for(let j=0;j<256;j++)for(let i=0;i<128;i++){
   const d=j/255,x=(i-63.5)/(15+45*d),k=(j*128+i)*4;
   pixels.data.set([255,243,210,Math.round(255*Math.min(1,d*12,(1-d)*6)*(.42*Math.exp(-1.7*x*x-2*d)+.78*Math.exp(-6*x*x-10*(d-.44)**2)))],k);
 }
 ctx.putImageData(pixels,0,0);
 const map=new T.CanvasTexture(canvas);
 const beam=new T.Mesh(new T.PlaneGeometry(7,16),new T.MeshBasicMaterial({
   map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
 }));
 beam.rotation.x=-Math.PI/2;beam.position.set(0,.064,8.65);rig.add(beam);
 const spill=new T.Mesh(new T.PlaneGeometry(1.25,2),beam.material.clone());
 spill.material.color.setHex(0xff1606);
 spill.rotation.set(-Math.PI/2,Math.PI,0,'YXZ');spill.position.set(0,.053,-1.28);rig.add(spill);
 let rear,previous=0,brake=0;
 for(const [z,y,color] of [[.617,.972,0xfff7e5],[-.326,.78,0xff2416]]){
   const lens=new T.Mesh(z>0?new T.CylinderGeometry(.04,.04,.012,16).rotateX(Math.PI/2):new T.BoxGeometry(.106,.043,.014),new T.MeshBasicMaterial({color}));
   if(z<0)rear=lens;
   lens.position.set(0,y,z);rig.add(lens);
 }
 rig.visible=false;scene.add(rig);
 return {update(p,yaw,mode,night,speed=0,dt=0,slope=0){
   brake=speed<previous-dt*1.2?.65:Math.max(0,brake-dt);
   previous=speed;
   rig.visible=!!p&&(mode==='on'||(mode==='auto'&&night>.1));
   if(!rig.visible)return;
   rig.position.copy(p);rig.rotation.y=yaw;
   const gain=mode==='on'?1:Math.min(1,night*2);
   const half=8+Math.min(4,speed*.5);
   beam.scale.y=half/8;beam.position.z=.65+half;
   beam.material.opacity=gain;
   const grade=T.MathUtils.clamp(slope,-.15,.15);
   for(const patch of [beam,spill]){
     patch.position.y=.064+patch.position.z*grade;
     patch.rotation.x=-Math.PI/2-Math.atan(grade)*Math.sign(patch.position.z);
   }
   const stop=Math.min(1,brake*6);
   rear.material.color.setRGB(.68+.32*stop,.008+.14*stop,.003+.03*stop);
   spill.material.opacity=gain*(.24+.56*stop);
 },dispose(){scene.remove(rig);map.dispose();for(const o of rig.children){o.geometry.dispose();o.material.dispose()}}};
}
