// Illustrative sites screened offline against the simulator's OSM layers.
// Coordinates in metres. Power rows are [startX,startZ,stepX,stepZ,count].
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import sites from './utility-sites.json';

function model(kind){
  const parts=[],steel=0x81888a,dark=0x424949,up=new T.Vector3(0,1,0);
  function part(g,x,y,z,color){
    const c=new T.Color(color),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    parts.push(g.translate(x,y,z));
  }
  function beam(a,b,w=.15,color=steel){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.BoxGeometry(w,v.length(),w);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()));
    part(g,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,color);
  }
  if(kind==='cell'){
    part(new T.CylinderGeometry(.32,.89,46,12),0,23,0,steel);
    part(new T.BoxGeometry(4,1,4),0,.5,0,0x93928c);
    part(new T.BoxGeometry(2.4,2.6,3.6),3,1.3,0,0xb4b7ac);
    for(const y of [38,44]){
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3+(y===38?.4:0),s=Math.sin(a),c=Math.cos(a);
        beam([0,y,0],[2*s,y,2*c],.21,dark);
        beam([2*s-1.4*c,y,2*c+1.4*s],[2*s+1.4*c,y,2*c-1.4*s],.16,dark);
        for(const j of [-1,0,1])part(new T.BoxGeometry(.58,2.6,.32).rotateY(a),2*s+j*c,y,2*c-j*s,0xd1d4ce);
      }
    }
    part(new T.CylinderGeometry(.8,.64,.55,12).rotateZ(Math.PI/2),.72,33,0,0xc5c8c4);
    beam([0,46,0],[0,49,0],.14);
  }else if(kind==='grid'){
    const levels=[[0,4],[6,3],[12,2],[18,1.25],[24,1],[30,.8],[36,.5],[40,.23]];
    for(const x of [-1,1])for(const z of [-1,1]){
      part(new T.BoxGeometry(1.3,1,1.3),4*x,.5,4*z,0x999790);
      for(let i=1;i<levels.length;i++){
        const [a,r]=levels[i-1],[b,t]=levels[i],p=[x*r,a,z*r];
        beam(p,[x*t,b,z*t],.32);
        beam(p,[-x*t,b,z*t],.18,dark);
        beam(p,[x*t,b,-z*t],.18,dark);
        beam(p,[-z*r,a,x*r]);
      }
    }
    for(const y of [24,30,36])for(const side of [-1,1]){
      const tip=side*(y===30?8:6);
      beam([0,y,0],[0,y,tip],.27);
      beam([0,y+2.6,0],[0,y,tip]);
      beam([0,y,tip],[0,y-2,tip],.29,0x334942);
      for(let j=1;j<=6;j++)part(new T.CylinderGeometry(.23,.23,.13,6),0,y-j*.29,tip,0x485c58);
    }
  }else{
    for(const y of [24,30,36])for(const side of [-1,1]){
      const at=t=>[240*t,y-2-22*t*(1-t),side*(y===30?8:6)];
      for(let i=0;i<12;i++)beam(at(i/12),at((i+1)/12),.106,0x303536);
    }
  }
  return mergeGeometries(parts);
}

export function utilityTowers(scene){
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  function batch(kind,count){
    const mesh=new T.InstancedMesh(model(kind),mat,count);
    mesh.name='Houston '+kind;mesh.frustumCulled=false;mesh.count=0;
    scene.add(mesh);return mesh;
  }
  const n=sites.power.reduce((s,row)=>s+row[4],0);
  const cells=batch('cell',sites.cell.length),grid=batch('grid',n),wire=batch('wire',n);
  const matrix=new T.Matrix4();
  let lastX=Infinity,lastZ=Infinity;
  function place(mesh,x,z,angle){
    mesh.setMatrixAt(mesh.count++,matrix.makeRotationY(angle).setPosition(x,0,z));
  }
  return ({x,z})=>{
    if((x-lastX)**2+(z-lastZ)**2<80**2)return;
    lastX=x;lastZ=z;
    cells.count=grid.count=wire.count=0;
    for(const [a,b] of sites.cell)if((x-a)**2+(z-b)**2<4800**2)place(cells,a,b,0);
    for(const [a,b,u,v,count] of sites.power){
      if((x-a)**2+(z-b)**2>(9600+count*240)**2)continue;
      const angle=-Math.atan2(v,u);
      for(let i=0;i<count;i++){
        const px=a+i*u,pz=b+i*v,d=(x-px)**2+(z-pz)**2;
        if(d<9600**2)place(grid,px,pz,angle);
        if(i<count-1&&d<4650**2)place(wire,px,pz,angle);
      }
    }
    for(const m of [cells,grid,wire]){m.visible=m.count>0;m.instanceMatrix.needsUpdate=true}
  };
}
