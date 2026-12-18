import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Generate the small-scale branching and leaf silhouettes just once.
// Crossed sheets through the centre and four offset boughs keep parallax
// when the camera orbits. Instance colours supply the individual leaf tones.
let shared;
export function liveOak(){
  if(shared)return shared;
  let map=null;
  if(typeof document!=='undefined'){
  let seed=1928;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d'),ends=[];
  function branch(x,y,a,len,w,level){
    const px=x+len*Math.cos(a),py=y+len*Math.sin(a);
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo((x+px)/2+len*(rand()-.5)*.28,(y+py)/2,px,py);
    ctx.lineCap='round';ctx.lineWidth=w;ctx.strokeStyle='#615744';ctx.stroke();
    if(!level){ends.push([px,py]);return}
    for(const s of [-1,1])branch(px,py,a+s*(.15+rand()*.59)-.06*Math.cos(a),len*(.64+rand()*.16),w*.66,level-1);
  }
  for(let i=-3;i<=3;i++)branch(256,406,-Math.PI/2+i*.29,75+rand()*27,9,6);
  for(const tip of ends){
    const x=(tip[0]-256)/210,y=(tip[1]-202)/167;
    const radius=Math.max(1,Math.hypot(x,y));
    tip[0]=256+192*x/radius;tip[1]=201+163*y/radius;
  }
  ends.sort((a,b)=>b[1]-a[1]);
  for(const [x,y] of ends){
    const base=98+rand()*78+Math.max(0,300-y)*.29;
    for(let i=0;i<70;i++){
      const theta=rand()*6.28,r=Math.sqrt(rand()),dx=Math.cos(theta)*r*25,dy=Math.sin(theta)*r*18;
      const lum=Math.min(255,Math.floor(base+rand()*54-dy*2.9));
      ctx.fillStyle='rgb('+lum+','+lum+','+Math.floor(lum*.9)+')';
      ctx.beginPath();ctx.ellipse(x+dx,y+dy,1.1+rand()*3.1,1.3+rand()*1.9,theta,0,6.29);ctx.fill();
    }
  }
  const tex=new T.CanvasTexture(canvas);tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace;
  map=tex;
  }
  const planes=[];
  for(let i=0;i<4;i++){
    const p=new T.PlaneGeometry(3.25,2.58,2,2),pos=p.attributes.position;
    for(let k=0;k<pos.count;k++){
      const x=pos.getX(k),y=pos.getY(k);
      pos.setZ(k,(1-x*x*.38-y*y*.45)*.53);
    }
    p.rotateX(-.32);p.translate(0,1.38,-.1);p.rotateY(i*Math.PI*2/4);
    const n=p.attributes.normal;
    for(let k=0;k<n.count;k++){
      const v=new T.Vector3(pos.getX(k),pos.getY(k)-1.12,pos.getZ(k)).normalize();
      n.setXYZ(k,v.x,v.y,v.z);
    }
    planes.push(p);
  }
  const mat=new T.MeshLambertMaterial({map,alphaTest:.32,side:T.DoubleSide});
  mat.forceSinglePass=true;
  return shared={geo:mergeGeometries(planes),mat};
}
