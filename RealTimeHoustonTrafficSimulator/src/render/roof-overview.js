import * as T from 'three';
// One four-vertex roof per footprint. Reuse the street layer's binary tiles.
// Far buildings only need the outline, orientation, height and roof shade.
export function roofTile(a,x,z,material){
  const g=new T.InstancedBufferGeometry(), count=a.length/8;
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,-.5,-.5,0,.5,.5,0,.5,.5,0,-.5],3));
  g.setIndex([0,1,2,0,2,3]);
  const data=new Float32Array(count*6);
  const cells=new Uint8Array(count);
  for(let i=0,j=0;i<a.length;i+=8){
    cells[i/8]=Math.min(3,Math.floor(a[i]/10000))+4*Math.min(3,Math.floor(a[i+1]/10000));
    data[j++]=a[i]*.1;data[j++]=a[i+1]*.1;
    data[j++]=a[i+2]*.094;data[j++]=a[i+3]*.094;
    data[j++]=a[i+4]/20000;data[j++]=Math.min(10,Math.max(3,a[i+5]*.1));
  }
  const buf=new T.InstancedInterleavedBuffer(data,6);
  g.setAttribute('roofBox',new T.InterleavedBufferAttribute(buf,4,0));
  g.setAttribute('roofAH',new T.InterleavedBufferAttribute(buf,2,4));
  g.instanceCount=count;
  g.boundingSphere=new T.Sphere(new T.Vector3(2000,5,2000),3000);
  const m=new T.Mesh(g,material);m.position.set(x*4000,0,z*4000);m.name='Aerial roof outlines';
  m.userData.refresh=(active)=>{
    let mask=0;
    for(let j=0;j<16;j++)if(active.has((x*4+j%4)+'_'+(z*4+(j>>2))))mask|=1<<j;
    if(mask===m.userData.mask)return;
    m.userData.mask=mask;
    for(let j=0;j<count;j++)data[j*6+2]=(mask&(1<<cells[j]))?0:a[j*8+2]*.094;
    buf.needsUpdate=true;
  };
  return m;
}
export function roofOverview(root,eco){
  const tiles=new Map(),m=new T.MeshLambertMaterial({side:T.DoubleSide});
  m.onBeforeCompile=s=>{
    s.vertexShader='attribute vec4 roofBox; attribute vec2 roofAH; varying float toneR;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>',`
      float cs=cos(roofAH.x),sn=sin(roofAH.x);
      vec2 posR=roofBox.xy+mat2(cs,-sn,sn,cs)*(position.xz*roofBox.zw);
      vec3 transformed=vec3(posR.x,roofAH.y,posR.y);
      toneR=fract(roofBox.x*.023+roofBox.y*.017);`);
    s.fragmentShader='varying float toneR;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      diffuseColor.rgb=mix(vec3(.054,.052,.048),vec3(.24,.21,.18),toneR);
      if(toneR>.82)diffuseColor.rgb=vec3(.245,.092,.05);`);
  };
  const max=eco?18:48;
  return async function update(x,z,r,has,load,active=new Map()){
    const radius=r<1000||r>35000?0:Math.min(eco?8200:14500,3200+r*1.45);
    const list=[];
    if(radius)for(let i=Math.floor((x-radius)/4000);i<=Math.floor((x+radius)/4000);i++)
    for(let j=Math.floor((z-radius)/4000);j<=Math.floor((z+radius)/4000);j++){
      const id=i+'_'+j,dd=Math.hypot(i*4000+2000-x,j*4000+2000-z);
      if(dd<radius+1500&&has(id))list.push({id,i,j,dd});
    }
    list.sort((a,b)=>a.dd-b.dd);list.length=Math.min(max,list.length);
    const keep=new Set(list.map(v=>v.id));
    for(const [id,o] of tiles)if(!keep.has(id)){root.remove(o);o.geometry.dispose();tiles.delete(id);}
    const jobs=list.filter(v=>!tiles.has(v.id));
    const batch=jobs.slice(0,2);
    const loaded=await Promise.all(batch.map(v=>load(v.i,v.j,v.id)));
    for(const [idx,{id,i,j}] of batch.entries()){
      const a=loaded[idx];
      if(!a?.length)continue;
      const mesh=roofTile(a,i,j,m);root.add(mesh);tiles.set(id,mesh);
    }
    for(const mesh of tiles.values())mesh.userData.refresh(active);
    return jobs.length>2;
  };
}
