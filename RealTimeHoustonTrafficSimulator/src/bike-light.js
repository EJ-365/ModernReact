import * as T from 'three';

// Soft beam projected onto the road, without adding a scene-wide light pass.
export function bikeLight(scene){
 const rig=new T.Group(),canvas=document.createElement('canvas');
 canvas.width=128;canvas.height=256;
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(128,256);
 for(let j=0;j<256;j++)for(let i=0;i<128;i++){
   const d=j/255,x=(i-63.5)/(9+54*d),k=(j*128+i)*4;
   pixels.data.set([255,243,210,Math.round(225*Math.exp(-2*x*x)*Math.sin(Math.PI*d)**.6*(1-d)**1.35)],k);
 }
 ctx.putImageData(pixels,0,0);
 const map=new T.CanvasTexture(canvas);
 const beam=new T.Mesh(new T.PlaneGeometry(7,16),new T.MeshBasicMaterial({
   map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
 }));
 beam.rotation.x=-Math.PI/2;beam.position.set(0,.064,8.65);rig.add(beam);
 for(const [z,y,color] of [[.6,.965,0xfff3cf],[-.32,.78,0xff3825]]){
   const lens=new T.Mesh(new T.SphereGeometry(.046,8,5),new T.MeshBasicMaterial({color}));
   lens.position.set(0,y,z);rig.add(lens);
 }
 rig.visible=false;scene.add(rig);
 return {update(p,yaw,mode,night){
   rig.visible=!!p&&(mode==='on'||(mode==='auto'&&night>.1));
   if(!rig.visible)return;
   rig.position.copy(p);rig.rotation.y=yaw;
   beam.material.opacity=mode==='on'?.94:Math.min(.94,night);
 },dispose(){scene.remove(rig);map.dispose();for(const o of rig.children){o.geometry.dispose();o.material.dispose()}}};
}
