import * as T from 'three';

// Metres, nose along +Z. Bake fixed details into one painted mesh and one glass mesh.
export function jetRanger(col,acc,addNavLights){
 const g=new T.Group(),rotor=new T.Group(),tail=new T.Group();
 const paint=col??0xf7f8fa,trim=acc??0xe9edef,ink=0x192431,steel=0x8997a1,gold=0xf7ba53;
 const batches=new Map();
 function part(geo,tint,key='body'){
   const a=geo.index?geo.toNonIndexed():geo;
   const {position:p,normal:n}=a.attributes;
   if(!batches.has(key))batches.set(key,[[],[],[]]);
   const [pos,norm,rgb]=batches.get(key),c=new T.Color();
   for(let i=0;i<p.count;i++){
     pos.push(p.getX(i),p.getY(i),p.getZ(i));norm.push(n.getX(i),n.getY(i),n.getZ(i));
     c.set(typeof tint==='function'?tint(i,p):tint);
     rgb.push(c.r,c.g,c.b);
   }
 }
 function bake(key,parent,opts={}){
   const geo=new T.BufferGeometry();
   batches.get(key).forEach((a,i)=>geo.setAttribute(['position','normal','color'][i],new T.Float32BufferAttribute(a,3)));
   const mesh=new T.Mesh(geo,new T.MeshPhongMaterial({vertexColors:true,specular:0x454951,shininess:56,...opts}));
   mesh.name=key;mesh.castShadow=true;parent.add(mesh);return mesh;
 }
 function tube(points,r,color,key='body',segments=points.length*2){
   const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
   part(new T.TubeGeometry(path,segments,r,8),color,key);
 }
 function box(x,y,z,w,h,d,c,key){part(new T.BoxGeometry(w,h,d).translate(x,y,z),c,key)}
 function oval(x,y,z,w,h,d,c,key){part(new T.SphereGeometry(1,12,8).scale(w,h,d).translate(x,y,z),c,key)}
 // Cross sections from aft to nose. Split the actual skin along window seals
 // so the chin panes, windshield and side glazing cannot intersect the paint.
 const stations=[
 [-2.48,.22,1.66,1.21],[-2,.36,1.81,.96],[-1.52,.54,1.94,.53],
 [-1.08,.67,2,.3],[-.91,.704,2,.265],[-.86,.715,2,.26],[-.7,.73,2,.25],
 [-.14,.754,2,.24],[.07,.756,2,.24],[.11,.756,2,.24],[.2,.756,2,.24],
 [.24,.756,2,.24],[.5,.755,2,.24],[.99,.744,1.99,.24],[1.24,.731,1.967,.245],
 [1.28,.728,1.96,.25],[1.34,.722,1.94,.255],[1.39,.716,1.923,.26],
 [1.58,.69,1.84,.27],[1.82,.64,1.69,.29],[2.05,.558,1.5,.33],
 [2.23,.46,1.32,.397],[2.36,.344,1.15,.48],[2.43,.248,1,.565],
 [2.476,.135,.88,.648],[2.49,.003,.765,.76]];
 const windows=[[-.91,.11],[.2,1.28],[1.34,2.43]];
 const rows=[0,.045,.31,.57,.73,.79,.98,1.22,1.45,1.63,1.69,1.79,1.84,1.92,2.13,2.38,2.5,2.78,Math.PI];
 const pow=x=>Math.sign(x)*Math.abs(x)**.72;
 const skin=new T.BufferGeometry(),pos=[],idx=[],types=[];
 for(const side of [1,-1]){
   let last;
   for(const [z,w,top,base] of stations){
     const start=pos.length/3;
     const nose=T.MathUtils.smoothstep(z,1.3,2.49);
     rows.forEach((angle,j)=>{
       let a=angle;
       if(j===1)a=.015/Math.max(w,.08);
       if(j>=2&&j<=5)a-=nose*(j===2?.08:.18);
       const bend=.22*Math.cos(a)*Math.max(0,1-Math.abs(z-1.34)/.77);
       pos.push(side*w*pow(Math.sin(a)),(top+base+(top-base)*pow(Math.cos(a)))/2,z+bend);
       if(last===undefined||!j)return;
       const b=start+j-1,k=b-rows.length;
       idx.push(...(side>0?[k,b,k+1,k+1,b,b+1]:[k,k+1,b,k+1,b+1,b]));
       const window=windows.find(([l,r])=>last>=l&&z<=r);
       const front=window===windows[2];
       let color=j>=14?trim:j===13?gold:paint;
       if(window&&j>=(front?1:5)&&j<=10){
         color=j===(front?1:5)||j===10||last===window[0]||(!front&&z===window[1])?ink:'glass';
       }
       if(last>=2.43&&j<=10)color=j===1||j===10?ink:'glass';
       if(front&&last>=1.82&&z<=2.36&&j>=14&&j<=16)color='glass';
       types.push(color);
     });
     last=z;
   }
 }
 skin.setAttribute('position',new T.Float32BufferAttribute(pos,3));skin.setIndex(idx);skin.computeVertexNormals();
 const masks=[[],[]];
 types.forEach((c,i)=>masks[+(c==='glass')].push(...idx.slice(i*6,i*6+6)));
 const tint=types.filter(c=>c!=='glass');
 skin.setIndex(masks[0]);part(skin,i=>tint[Math.floor(i/6)]);
 skin.setIndex(masks[1]);part(skin,(i,p)=>new T.Color(0x10212c).lerp(new T.Color(0x608fa9),T.MathUtils.smoothstep(p.getY(i),.94,2)),'glass');
 // Turbine doghouse, intake recesses, twin exhaust lips and gearbox.
 oval(0,1.98,-.64,.46,.405,1.49,paint);
 oval(0,2.175,.04,.35,.245,.56,trim);
 for(const s of [-1,1]){
   oval(.355*s,2.16,-.41,.083,.143,.278,ink);
   for(let i=0;i<4;i++)box(.432*s,2.15,-.53+i*.073,.013,.152,.016,steel);
   for(const [r,y,z,c] of [[.111,2.305,-1.24,steel],[.087,2.325,-1.26,ink]])
     part(new T.CylinderGeometry(r,r,.26,14).rotateX(-.82).translate(.205*s,y,z),c);
   for(const z of [-.72,.39])box(s*.747,1.006,z,.042,.033,.152,steel);
   tube([[s*.58,.91,-1.59],[s*.74,.784,-1],[s*.772,.758,.15],[s*.753,.744,1],[s*.701,.693,1.59]],.012,trim);
   tube([[s*.91,-.2,-1.45],[s*.91,-.2,-1.2],[s*.91,-.2,1.61],[s*.91,-.165,1.87],[s*.91,-.025,2.13]],.057,ink);
   for(const z of [-.77,1.12]){
     tube([[0,.356,z],[s*.51,.316,z],[s*.69,.237,z],[s*.91,-.19,z]],.048,steel);
     box(s*.91,-.17,z,.13,.083,.16,ink);
   }
 }
 // Slender rising boom, swept fin, tail guard and stabilizer.
 part(new T.CylinderGeometry(.236,.088,5.2,16).rotateX(Math.PI/2+.045).translate(0,1.55,-4.88),paint);
 tube([[0,1.64,-2.35],[0,1.712,-4.7],[0,1.76,-7.44]],.038,trim);
 const fin=new T.Shape([[6.8,1.6],[7.41,2.8],[7.82,2.8],[7.48,1.68],[7.73,.76],[7.42,.76]].map(a=>new T.Vector2(...a)));
 part(new T.ExtrudeGeometry(fin,{depth:.064,bevelEnabled:false}).rotateY(Math.PI/2).translate(-.032,0,0),trim);
 tube([[0,.79,-7.58],[0,.61,-7.68],[0,.55,-7.99]],.018,steel);
 oval(0,1.58,-5.45,1.05,.048,.25,paint);
 for(const s of [-1,1])oval(s*1.01,1.61,-5.45,.028,.19,.222,trim);
 tube([[0,2.23,0],[0,2.86,0]],.061,steel);
 for(const [y,r] of [[2.45,.145],[2.64,.103],[2.78,.108]])part(new T.CylinderGeometry(r,r,.063,12).translate(0,y,0),ink);
 rotor.position.set(0,2.86,0);tail.position.set(-.21,1.68,-7.32);g.add(rotor,tail);
 tube([[-.25,1.68,-7.32],[.13,1.68,-7.32]],.06,steel);
 oval(0,0,0,.17,.093,.17,steel,'hub');
 for(const s of [-1,1]){
   box(0,0,s*.34,.12,.084,.65,steel,'hub');
   box(0,.026,s*2.725,.286,.035,4.4,ink,'blades');
   box(0,.026,s*5,.286,.035,.15,gold,'blades');
   box(0,0,s*.33,.034,.106,.66,ink,'tail');
   box(0,0,s*.695,.034,.106,.07,gold,'tail');
 }
 oval(0,0,0,.079,.079,.079,steel,'tail');
 bake('body',g);bake('glass',g,{specular:0xb8ddfc,shininess:95});
 bake('hub',rotor);bake('tail',tail);
 const blade=bake('blades',rotor,{transparent:true,opacity:.55,depthWrite:false});
 const disc=new T.Mesh(new T.CircleGeometry(5.075,56),new T.MeshBasicMaterial({color:0x344453,transparent:true,opacity:.09,side:T.DoubleSide,depthWrite:false}));
 disc.rotation.x=-Math.PI/2;disc.position.y=.05;rotor.add(disc);
 const beacon=new T.Mesh(new T.SphereGeometry(.048,8,6),new T.MeshBasicMaterial({color:0xff3020,transparent:true,opacity:.4}));
 beacon.position.set(0,2.815,-7.61);g.add(beacon);
 const nav=addNavLights(g,1.01,-7.45,-5.45,1.63,2.29);
 for(const sp of g.children.filter(o=>o.isSprite)){
   const kind=nav.find(([mat])=>mat===sp.material)?.[1];
   if(kind==='st')sp.position.z=-5.56;
   if(kind==='land')sp.position.y=.425;
   if(kind==='nav'&&!sp.position.x)sp.position.y=1.65;
   sp.scale.multiplyScalar(kind==='land'?1:.33);
 }
 Object.assign(g.userData,{rotor,prop:tail,beacon:beacon.material,gearDrop:.26,nav,rotorBlur:{blade:blade.material,disc}});
 return g;
}
