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
    // Triangular tapered mast. All braces, radio racks and dishes are
    // merged with the steelwork so the entire city shares one draw.
    const red=0xad3529,white=0xdddcd1,feed=0x292e31;
    function leg(i,y){
      const a=i*Math.PI*2/3,r=2.15-.026*y;
      return [r*Math.cos(a),y,r*Math.sin(a)];
    }
    for(let i=0;i<3;i++){
      const [x,,z]=leg(i,0);
      part(new T.BoxGeometry(.95,.64,.95),x,.32,z,0x9a9893);
      for(let j=0;j<12;j++){
        const y=4*j,paint=(j===4||j>=9)?red:(j<2?white:steel);
        const a=leg(i,y),b=leg(i+1,y),c=leg(i,y+4),d=leg(i+1,y+4);
        beam(a,c,.16,paint);beam(c,d,.1,paint);
        beam(a,d,.077,paint);beam(b,c,.077,paint);
      }
    }
    for(const x of [-.25,.25])beam([x,0,0],[x,48,0],.058,dark);
    for(let y=.4;y<48;y+=.56)beam([-.25,y,0],[.25,y,0],.04,dark);
    beam([-.38,0,.2],[-.38,46,.2],.105,feed);
    for(const y of [34,44]){
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3+(y===34?.45:0),sn=Math.sin(a),cs=Math.cos(a);
        const at=(u,h,r)=>[r*sn+u*cs,y+h,r*cs-u*sn];
        beam([0,y,0],at(0,0,2),.16,dark);
        for(const h of [-.72,.72]){
          beam(at(-1.1,h,1.88),at(1.1,h,1.88),.09,steel);
          beam(at(0,0,1),at(0,h,1.88),.09,dark);
        }
        for(const u of [-.84,.84]){
          part(new T.BoxGeometry(.49,2.72,.26).rotateY(a),...at(u,0,2.1),white);
          beam(at(u,-1.28,2.04),at(u,-1.75,1.94),.05,feed);
          beam(at(u,-1.75,1.94),at(0,-1.98,.3),.05,feed);
        }
        const h=i===1?1.98:-.1;
        beam(at(0,0,1.82),at(0,h,2.48),.115,dark);
        const r=i===1?.61:.39;
        const dish=new T.CylinderGeometry(r,r*.7,.35,16).rotateX(Math.PI/2).rotateY(a);
        part(dish,...at(0,h,2.52),0xd3d1bc);
      }
    }
    beam([0,46,0],[0,51,0],.12,steel);
    part(new T.CylinderGeometry(.15,.17,.36,8),0,50.7,0,0xe0442d);
    part(new T.BoxGeometry(1.65,2.35,2.6),3,1.18,0,0xb4b7ac);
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
    for(const [a,b] of sites.cell)if((x-a)**2+(z-b)**2<4800**2)place(cells,a,b,(a+b)%6.28);
    for(const [a,b,u,v,count] of sites.power){
      if((x-a)**2+(z-b)**2>(9600+count*240)**2)continue;
      const angle=-Math.atan2(v,u);
      for(let i=0;i<count;i++){
        const px=a+i*u,pz=b+i*v,d=(x-px)**2+(z-pz)**2;
        if(d<9600**2)place(grid,px,pz,angle);
        if(i<count-1&&d<4650**2)place(wire,px,pz,angle);
      }
    }
    for(const m of [cells,grid,wire]){m.visible=m.count>0;
      if(m.visible){
        m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,16*m.count);m.instanceMatrix.needsUpdate=true;
      }}
  };
}
