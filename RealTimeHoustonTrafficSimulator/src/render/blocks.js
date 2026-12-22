import {streetIndex,planCurb,drawCurb} from './residential-parking.js';
import {residentialStyle} from './houston-neighborhoods.js';
import {roofOverview} from './roof-overview.js';
import {palmCrown} from './royal-palm.js';
import {liveOak} from './live-oak.js';
import * as T from 'three';

// Soft architectural zones in the Houston road frame, not parcel boundaries.
const districts=[
  [29.746,-95.471,1550,1340,'uptown'],
  [29.751,-95.429,1740,1030,'river'],
  [29.728,-95.403,1240,520,'boulevard'],
  [29.718,-95.433,1460,1020,'west'],
  [29.765,-95.51,3210,1120,'memorial'],
  [29.701,-95.464,1000,1460,'west'],
  [29.57,-95.618,1510,1290,'river']
].map(([lat,lng,w,d,style])=>({x:60+(lng+95.3698)*96400,z:60-(lat-29.7604)*111045,w,d,style}));
export function homeDistrict(x,z,w,d,height){
  if(Math.abs(x+23145)<920&&Math.abs(z-21605)<740&&w>=13&&d>=12&&w*d>=270&&w*d<1520&&Math.max(w/d,d/w)<2.6&&height<12)return 'royale';
  if(w<10||d<9||w*d>1120||w>40||d>41||height>=10)return null;
  for(const a of districts)if(((x-a.x)/a.w)**2+((z-a.z)/a.d)**2<1){
    if(w*d>690&&(a.style!=='river'&&a.style!=='memorial'||height>8.4||Math.max(w/d,d/w)>2.35))return null;
    return a.style;
  }
  return null;
}

// Distance 45 with zero direction is an unmatched footprint in the block data.
export function yardDepth(dist,d,road,r){
  if((dist>=44.99&&road===0)||dist>45)return 0;
  const c=Math.cos(road-r),length=dist-d*.5;
  return c>.82&&length>2.5?length*c:0;
}

// One 4 km download holds sixteen independently culled neighbourhoods.
// Coordinates are metres in the same frame as roads. Frontage direction
// points to the closest road edge, not to an assumed grid.
export function neighbourhoods({root,geos,mats,instanced,base,eco,localTile}){
  const oak=liveOak();
  const fronds=palmCrown(),frondMat=new T.MeshLambertMaterial({side:T.DoubleSide});
  const stem=new T.CylinderGeometry(.16,.32,1,8).translate(0,.5,0);
  const source=new Map(),active=new Map(),failed=new Set();
  let files, running=false;
  fetch(base+'blocks/index.json').then(r=>r.json()).then(j=>files=new Set(j.files)).catch(()=>{});
  const available=k=>files?.has(k+'.bin')&&!failed.has(k);
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const porch=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xffce8e});
  porch.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 porchUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nporchUV=uv*2.-1.;');
    s.fragmentShader='varying vec2 porchUV;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=exp(-dot(porchUV,porchUV)*4.8);\n#include <opaque_fragment>');
  };
  const porchBulb=new T.MeshBasicMaterial({color:0xffdc9f});
  const tyres=new T.CylinderGeometry(.335,.335,.225,10).rotateZ(Math.PI/2);
  const shade=new T.MeshBasicMaterial({color:0x14150e,transparent:true,opacity:.52,depthWrite:false});
  shade.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 padUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npadUV=abs(uv*2.-1.);');
    s.fragmentShader='varying vec2 padUV;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=1.-smoothstep(.48,1.,max(padUV.x,padUV.y));\n#include <opaque_fragment>');
  };
  const yard=new T.MeshLambertMaterial({map:mats.land.map,polygonOffset:true,polygonOffsetFactor:-.4,polygonOffsetUnits:-1});
  const walls=[0xf3e4ce,0xc0c9c6,0xa57966,0xf5efe4,0xbca080,0xb4b3ab,0x9c7159,0x889496];
  const roofs=[0x443d36,0x524841,0x423c3a,0x6f635a,0x3b4145,0x625951,0x87513b];
  const leaves=[0x5a7139,0x36582d,0x75824c,0x3f5230,0x526d37,0x637849];
  const turf=[0x728548,0x59723e,0x74844e,0x849453,0x617b45];
  const stats={loaded:0,drawn:0};
  const overview=roofOverview(root,eco);
  async function get(i,j,raw=false){
    const x=Math.floor(i/4),z=Math.floor(j/4),key=x+'_'+z;
    if(!available(key))return [];
    if(!source.has(key)){
      try{
        const res=await fetch(base+'blocks/'+key+'.bin');
        if(!res.ok)throw Error(res.status);
        const a=new Uint16Array(await res.arrayBuffer());
        if(a.length%8)throw Error('partial tile');
        const rows=Array.from({length:16},()=>[]);
        for(let p=0;p<a.length;p+=8){
          const ix=Math.min(3,Math.floor(a[p]/10000)),iz=Math.min(3,Math.floor(a[p+1]/10000));
          rows[ix+4*iz].push(p);
        }
        source.set(key,{a,rows});
        if(source.size>22)source.delete(source.keys().next().value);
      }catch(e){failed.add(key);
        setTimeout(()=>{failed.delete(key);settled=null},30000);
        return []}
    }
    const {a,rows}=source.get(key);
    if(raw)return a;
    return rows[(i-4*x)+4*(j-4*z)].map(p=>[x*4000+a[p]*.1,z*4000+a[p+1]*.1,a[p+2]*.1,a[p+3]*.1,
      a[p+4]/20000,a[p+5]*.1,(a[p+6]<<16>>16)/10000,(a[p+7]&8191)*.01,a[p+7]>>>13]);
  }

  function build(rows,level,index){
    const fronts=[];
    const palms=[],stems=[],g=new T.Group(),lit=[],bulbs=[],wheels=[],home=[],top=[],solid=[],plants=[],trunks=[],trees=[],lawns=[],pads=[],far=[];
    const close=level===2,mid=level>=1;
    let n=0;
    for(const [x,z,width,depth,angle,height,road,dist,mask] of rows){
      if(window.HTS_HOUSE_EXCL?.(x,z)||window.HTS_AIRPORTS2?.inAerodrome(x,z))continue;
      n++;
      let seed=Math.imul(Math.round(x*10),138457)^Math.imul(Math.round(z*10),793903);
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const pick=a=>a[Math.floor(rand()*a.length)];
      const r=angle+Math.round((road-angle)/(Math.PI/2))*Math.PI/2;
      const sideways=Math.abs(Math.sin(r-angle))>.5;
      const w=(sideways?depth:width)*.94,d=(sideways?width:depth)*.94;
      const style=residentialStyle(x,z,w,d,height);
      const post=style==='tanglewood'||style==='broad',bungalow=style==='heights'||style==='montrose';
      const district=post?style:homeDistrict(x,z,w,d,height);
      const royal=district==='royale',estate=!!district, classic=post||royal||district==='river'||district==='boulevard'||district==='uptown';
      const small=estate||(style!=='garden'&&w*d<490&&depth<33&&height<12), shed=w*d<60;
      const h=style==='garden'?Math.max(6.15,height):post?Math.max(height,6.65):royal?Math.max(7.35,height):estate?(height>0?Math.max(3.5,height):classic?7:6.6):small?(shed?2.7:height>6.2?6.25:height>0?3.25:rand()<.28?6.4:3.45):
        Math.max(4,Math.min(104,height||((w*d>2300?8:5)+Math.floor(rand()*3)*3)));
      const wall=bungalow?pick([0xe5e1d4,0xa7b8ab,0xb6c7ca,0xd7be9c,0xd4cec3]):style==='garden'?pick([0xc1a48d,0xe1d2ba,0xb88264,0xb7b5a9]):royal?pick([0xeadbc1,0xd5ba99,0xffefd6,0xe1d6c9]):estate?pick(classic?[0xbc8269,0xefe1c5,0xe2d1b5,0xab6851]:[0xe9e4d9,0xbaa18b,0xcac2b7]):small?pick(walls):pick([0xaaa298,0xb9b6ac,0xaba192,0xc1c0be,0xb09b89]);
      const roof=royal?pick([0x814832,0x60362a,0x945035,0x404148]):estate?pick(classic?[0x433c39,0x414447,0x744336]:[0x32383c,0x464747]):small?pick(roofs):pick([0x85827b,0x737778,0x938f83,0x575956]);
      const co=Math.cos(r),si=Math.sin(r);
      const L=yardDepth(dist,d,road,r),front=L>0;
      const mature=estate||L>11&&w>=12;
      const paved=(u,v)=>window.HTS_LIGHTS2?.onPave(x+u*co+v*si,z-u*si+v*co,.25);
      function put(arr,u,v,y,sx,sy,sz,c,rot=r){
        if((arr===trees||arr===trunks)&&(mask&(v===-d*.46?2:1)))return;
        if(arr===plants&&(mask&4))return;
        if(close&&(arr===trees||arr===trunks||arr===plants)&&paved(u,v))return;
        arr.push({x:x+u*co+v*si,z:z-u*si+v*co,y,sx,sy,sz,r:rot,c});
      }
      const rise=Math.min(bungalow?2.25:estate?4.8:4,w*(classic?.255:estate?.22:.195)+rand()*.48);
      if(level===-1){put(far,0,0,0,w,h+(small?1.25:0),d,roof);continue}
      if(!mid){
        // Keep roof and siding separate at street-view distances, even across a tile edge.
        put(home,0,0,0,w,h,d,wall);
        if(small)put(top,0,0,h,w*.96,rise/.42,d*.96,roof);
        else put(far,0,0,h,w+.22,.36,d+.22,roof);
        if(small&&!shed&&(!eco||((seed>>>1)%3===0))){
          // Keep the first street tree in place across detail transitions.
          const length=L;
          const side=rand()<.5?-1:1;
          pick(turf);
          const tree=pick(leaves),ht=(mature?11:7)+rand()*7;
          put(trees,-side*(front?w*.38:w*.58),front?d*.5+Math.min(length*.56,mature?11:6):-d*.45,0,ht*.33,ht*.43,ht*.33,tree,rand()*6);
        }
        continue;
      }
      put(home,0,0,0,w,h,d,wall);
      put(pads,0,0,.19,w+5,1,d+5,0xffffff);
      if(!small){
        put(solid,0,0,h,w+.32,.35,d+.32,roof);
        if(style==='garden'&&front&&L>3){
          const floors=Math.max(2,Math.round(h/3.2));
          for(let j=1;j<floors;j++){
            put(solid,0,d/2+.59,j*h/floors,w,.19,1.27,0xe0dbcb);
            put(solid,0,d/2+1.17,j*h/floors+.83,w,.12,.09,0x454846);
          }
          if(close)for(let k=-w*.45;k<=w*.45;k+=5)
            put(solid,k,d/2+1.12,.2,.18,h-.2,.18,0x635e54);
          put(solid,0,d/2+1.5,.17,w,.08,2.8,0xbeb6a6);
          if(L>7)for(const sign of [-1,1])put(trees,w*.39*sign,d/2+4.8,0,3.2,4,3.1,0x54723d,sign);
        }
        if(close){
          for(const side of [-1,1]){
            put(solid,side*w/2,0,h+.3,.26,.6,d,0xaaa79f);
            put(solid,0,side*d/2,h+.3,w,.6,.26,0xaaa79f);
          }
          for(let i=0;i<Math.min(9,w*d/300);i++){
            const u=(rand()-.5)*w*.68,v=(rand()-.5)*d*.68;
            put(solid,u,v,h+.36,2.5,1.25,2,0xccc9bd);
            put(solid,u,v,h+1.62,1.2,.06,1.2,0x535658);
          }
        }
        continue;
      }
      put(top,0,0,h,w*.96,rise/.42,d*.96,roof);
      if(shed)continue;
      const length=L;
      const side=rand()<.5?-1:1;
      const green=pick(turf),tree=pick(leaves);
      const heightT=(mature?11:7)+rand()*7;
      const v=front?d*.5+Math.min(length*.56,mature?11:6):-d*.45;
      const u=-side*(front?w*.38:w*.58);
      put(trees,u,v,0,heightT*.33,heightT*.43,heightT*.33,tree,rand()*6);
      // Preserve a readable street pattern when the camera crosses a detail boundary.
      if(!close&&front){
        put(lawns,0,L*.5-.7,.145,w+1,1,d+L+1.4,green);
        put(solid,side*w*.265,d*.5+L*.5,.165,Math.min(w*.39,4),.075,L,0x99968a);
      }
      if(mature&&w>11){
        const garden=(u,v,size,color,turn)=>{
          if(mask&1||paved(u,v))return;
          put(trees,u,v,0,size*.36,size*.415,size*.36,color,turn);
          if(close){
            put(trunks,u,v,0,size*.19,size*.6,size*.19,0x554635);
            put(pads,u,v,.224,size*1.03,1,size*.92,0xffffff);
          }
        };
        if(front&&L>20)garden(-side*w*.32,d*.5+L-4.1,9+w*.13,0x446331,1.78);
        if(front&&L>12&&w>16)garden(side*w*.465,d*.5+L*.54,10+d*.11,0x536d39,.64);
        if(!front&&estate&&w>17)garden(side*w*.57,d*.27,11.5,0x40592c,.73);
      }
      if(bungalow&&front&&L>3.4){
        const y=Math.min(h-.1,3.1),span=w*.78;
        put(solid,0,d/2+.94,.22,span,.32,2.1,0xc8bfaa);
        put(top,0,d/2+.88,y,span,2.6,2.45,roof);
        put(solid,0,d/2+1.94,y-.2,span,.24,.29,0xf6efe0);
        for(const j of [-1,0,1])put(solid,j*span*.46,d/2+1.77,.45,.25,y-.45,.25,0xf6efe0);
      }
      if(post&&front&&L>8){
        // Two inset side wings and a porte-cochere facing the road.
        for(const j of [-1,1]){
          const at=j*w*.355;
          put(home,at,d/2+1.22,0,w*.24,h*.94,2.6,wall);
          put(top,at,d/2+.98,h*.94,w*.255,4.65,3.3,roof);
          put(solid,at,d/2+2.59,h*.48,w*.26,.19,.28,0xe6d9c4);
          if(close)for(let k=0;k<3;k++)put(plants,at+(k-1)*.95,d/2+3.35,.15,.81,.56,.72,0x46673e);
        }
      }
      if(royal&&front&&L>6){
        for(const sign of [-1,1]){
          const pu=sign*w*.435,pv=d*.5+L*.64;
          if(!(mask&1)&&!paved(pu,pv)){
            const tall=8.3+1.35*Math.sin(x+sign);
            put(stems,pu,pv,0,1,tall,1,0x93795a);
            put(palms,pu,pv,tall,1,1,1,0x41692e,r+sign);
          }
          const wing=sign*w*.355;
          put(home,wing,d*.5,.05,w*.26,h*.92,4.5,wall);
          put(top,wing,d*.5,h*.92,w*.30,5.6,5.2,roof);
          if(close){
            put(solid,wing,d*.5+2.29,3.65,w*.26,.26,.46,0xfbe7ce);
            for(const j of [-1,1])put(solid,wing+j*w*.114,d*.5+2.29,.16,.35,h*.91,.42,0xf7e3c6);
          }
        }
      }
      if(!close)continue;
      if(!estate&&front&&L>5&&w>10&&x%4<1&&!(mask&4)){
        const edge=d*.5+L-1.6,post=-side*w*.29;
        if(!paved(post,edge)){
          put(solid,post,edge,.16,.14,.95,.14,0x755c47);
          put(solid,post,edge,1.11,.31,.24,.48,0x363d42);
          put(plants,post+.54,edge,.18,.8,.58,.76,0x496834);
        }
      }
      put(trunks,u,v,0,heightT*.19,heightT*.61,heightT*.19,0x665140);
      if(rand()<.46||estate){
        const uu=side*w*.56,vv=-d*.46,hh=heightT*.74;
        put(trees,uu,vv,0,hh*.34,hh*.43,hh*.34,pick(leaves),rand()*6);
        put(trunks,uu,vv,0,hh*.2,hh*.61,hh*.2,0x665140);
        put(pads,uu,vv,.22,hh,1,hh,0xffffff);
      }
      put(pads,u,v,.22,heightT*.98,1,heightT*.83,0xffffff);
      if(estate){
        // Keep massing and eaves inside the lot even without a safe front setback.
        put(solid,0,0,h-.24,w+.23,.26,d+.23,classic?0xf3e9d8:0x464442);
        if(h>5.8)put(solid,0,0,h*.48,w+.12,.15,d+.12,classic?0xe0cfb6:0x725542);
        if(classic)for(const end of [-1,1]){
          put(solid,end*w*.39,-d*.07,h-.1,.84,rise+.38,1.1,wall);
          put(solid,end*w*.39,-d*.07,h+rise+.28,1,.2,1.25,0x514c49);
        }
      }
      if(estate&&w>14){
        // Recessed centre with projecting gabled wings on wide homes.
        const face=d*.5,wing=w*.235;
        for(const end of [-1,1]){
          const a=end*w*.355;
          put(top,a,d*.23,h-.07,wing,rise*1.58,d*.54,roof, r);
          put(solid,a,face+.04,h-.3,wing,.28,.38,0xe3d8c6);
        }
      }
      if(!front){
        put(lawns,0,0,.145,w+2,1,d+3,green);
        continue;
      }

      if(L>7&&w>9&&!(mask&4)){
        const edge=d*.5+L-2.7,hedge=-side*w*.32;
        put(solid,hedge,edge,.18,w*.32,.57,.82,0x3c562a);
        if(estate||((seed>>>0)%7===0&&w>11)){
          const petal=[0xefb8b7,0xffecd1,0xae597e,0xeab561][(seed>>>3)&3];
          const bed=hedge,span=Math.min(w*.27,4.6);
          put(solid,bed,edge+.52,.17,span,.16,.65,0x604534);
          for(let j=-2;j<=2;j++){
            const px=bed+j*span*.19;
            put(plants,px,edge+.55,.35,.58,.32,.49,0x4c7038);
            put(plants,px+.07,edge+.61,.58+(j%2)*.04,.23,.16,.22,petal);
          }
        }
        if(estate){
          const tint=pick([0xb56271,0xe1c9c1,0xd09a91,0x768b42]);
          for(let j=-2;j<=2;j++)put(plants,hedge+j*w*.055,edge-.46,.45,.58,.36,.53,tint);
          for(const end of [-1,1]){
            const x=end*1.48;
            put(solid,x,edge,.19,.58,1.18,.58,wall);
            put(solid,x,edge,1.37,.68,.12,.68,0xe5d7c3);
            put(bulbs,x,edge,1.52,.21,.29,.21,0xffe2ac);
          }
        }
      }
      if(estate&&L>4.8){
        const face=d*.5, trim=classic?0xf4ebd8:0x493b31;
        // Portico, flanking lanterns, twin garden beds and clipped hedges.
        const canopy=classic&&h>6?h-.3:3.27;
        put(solid,0,face+1,canopy,w*.45,.26,2.52,trim);
        if(classic)put(top,0,face+1,canopy+.26,w*.44,2.65,2.5,roof);
        for(const end of [-1,1]){
          put(solid,end*w*.175,face+1.85,.38,.32,canopy-.37,.32,trim);
          put(solid,end*w*.175,face+1.85,canopy-.24,.5,.24,.5,trim);
          put(bulbs,end*.94,face+.22,2.08,.17,.4,.19,0xffd69f);
          put(solid,end*1.47,face+2.55,.27,1,.44,.75,0xada18d);
          if(!(mask&4))put(plants,end*1.47,face+2.55,.55,.72,.67,.68,0x46622f);
          if(L>8&&!(mask&4))put(solid,end*1.57,face+L*.54,.22,.66,.68,L-5.9,0x38522d);
        }
        if(!classic&&h>5)for(let j=-2;j<=2;j++)put(solid,j*.29,face+.18,3.56,.12,Math.max(.1,h-3.6),.18,0x815d42);
      }
      if(rand()<.68&&(!estate||L<=4.8)){
        put(lit,0,d*.5+2.1,.29,7.3,1,8.7,0xffffff);
        put(lit,0,d*.5+1,.57,4.9,1,4,0xffdfad);
        put(bulbs,.77,d*.5+.25,2.15,.22,.36,.2,0xffffff);
      }
      put(lawns,0,L*.5-.7,.145,w+2.8,1,d+L+1.4,green);
      const driveX=side*w*.265;
      let frontage;
      if(index){
        const tone=(Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))>>>0;
        const edge=d*.5+L;
        fronts.push(frontage={x:x+si*edge,z:z+co*edge,r,driveX,tone,
          candidate:!estate&&w>=11.7&&L>=7.5&&L<22&&Math.cos(road-r)>.998&&tone%5===0});
      }
      put(solid,driveX,d*.5+L*.5,.165,Math.min(w*.39,4),.075,L,0x9b968a);
      if(L>8&&w>7.8&&rand()<.58){
        const v=d*.5+3.5,paint=pick([0x3d505e,0xd8d9d8,0x2c3135,0x762a24,0xf2eee4,0x8a8d90]);
        const suv=rand()>.53;
        put(pads,driveX,v,.222,2.5,1,5.5,0xffffff);
        put(solid,driveX,v+2.28,.79,.53,.22,.042,0xaba799);
        put(solid,driveX,v+2.28,.59,1.81,.14,.07,0x292a2b);
        put(solid,driveX,v,.58,1.87,.67,4.55,paint);
        put(solid,driveX,v+(suv ? .32:0),1.24,1.63,suv ? .68:.53,suv?3.25:2.6,0x273440);
        put(solid,driveX,v+(suv ? .32:0),suv?1.92:1.77,1.65,.1,suv?3.24:2.56,paint);
        for(const side of [-1,1]){
          put(solid,driveX+side*.65,v+2.29,1.01,.39,.16,.05,0x8d2520);
          put(solid,driveX+side*.65,v-2.29,.96,.45,.15,.05,0xe5e5d8);
          put(solid,driveX+side*.82,v,1.24,.08,.61,.15,paint);
          for(const vz of [-1.44,1.44])put(wheels,driveX+side*.87,v+vz,.56,1,1,1,0x191a1b);
        }
      }
      const walkStart=solid.length;
      put(solid,0,d*.5+L-1.25,.18,w+1.2,.085,1.4,0xc4beae);
      put(solid,0,d*.5+L-2,.19,w+1.2,.12,.14,0x9d9a90);
      if(frontage?.candidate)frontage.setBackWalk=()=>{
        for(let k=walkStart;k<walkStart+2;k++){
          solid[k].x-=1.45*si;solid[k].z-=1.45*co;
        }
      };
      put(solid,0,d*.5+1,.22,w*.39,.31,2.1,0xb1a692);
      put(solid,0,d*.5+1,2.87,w*.43,.2,2.35,roof);
      if(!estate||L<=4.8)for(const k of [-1,1]){
        put(solid,k*w*.176,d*.5+1.8,.47,.2,2.44,.2,0xf2eee3);
        put(solid,k*w*.176,d*.5+1.8,.38,.4,.7,.4,wall);
      }
      put(solid,0,d*.5+.48,.27,1.65,.18,.78,0x908477);
      put(solid,0,d*.5+.88,.19,1.9,.12,.38,0xafa492);
      put(solid,0,d*.5+.06,.45,1.08,2.25,.14,pick([0x60362a,0x2e4040,0x784236]));
      put(solid,0,d*.5+.14,1.68,.68,.72,.04,0x34434a);
      put(solid,0,d*.5+L*.5,.17,.93,.07,L,0xbbb3a1);
      if(rand()<.56&&!estate)put(solid,-.13*w,-d*.16,h+rise*.55,.78,rise*.65,.94,0x88594a);
      if(estate&&L>11&&w>14){
        for(const sign of [-1,1])put(solid,driveX+sign*2.08,d*.5+L*.5,.205,.14,.07,L,0x74665c);
        for(let j=3;j<L-1;j+=3)put(solid,driveX,d*.5+j,.238,3.95,.016,.065,0x74665c);
      }
      if(w>9){
        put(solid,driveX,d*.5+.07,.27,Math.min(w*.38,5.3),2.45,.16,estate?0x765443:0xdddbce);
        for(let k=0;k<5;k++)put(solid,driveX,d*.5+.17,.44+k*.46,Math.min(w*.36,5.2),.035,.05,0x897f71);
      }
      if(w>6){
        put(top,-side*w*.21,d*.29,h-.05,w*.5,rise*1.85,d*.54,roof);
        put(home,-side*w*.21,d*.5+.39,.2,w*.48,h-.19,.76,wall);
        put(solid,-side*w*.34,d*.5+.7,.19,w*.24,.86,.84,0x46582b);
        put(solid,-side*(w*.5+.28),-d*.22,0,.12,1.75,d*.62,0x8c7457);
      }
      for(let k=0;k<3;k++)put(plants,-side*(.25+k*.09)*w,d*.5+.7,0,.58,.57,.59,pick(leaves));
    }
    const cars=planCurb(index,fronts,(x,z,tx,tz)=>
      window.HTS_OSM_CITY?.occupied?.(x,z,1.12)||
      window.HTS_LIGHTS2?.onPave?.(x-tz*2.4,z+tx*2.4,.3),trunks);
    for(const car of cars)drawCurb(car,solid,wheels,pads);
    const add=(geometry,material,list,cast=false)=>{
      if(!list.length)return;
      const m=instanced(geometry,material,list,cast);
      if(geometry===geos.body&&material===mats.flat)m.receiveShadow=true;
      g.add(m);
    };
    add(fronds,frondMat,palms);
    add(stem,mats.flat,stems);
    add(geos.body,mats.flat,far);
    add(geos.body,mats.body,home,close);
    add(geos.roof,mats.roof,top,close);
    add(geos.body,mats.flat,solid,close);
    add(geometry,yard,lawns);
    add(geometry,shade,pads);
    add(geometry,porch,lit);
    add(geos.body,porchBulb,bulbs);
    add(tyres,mats.flat,wheels);
    if(!close)for(const t of trees)trunks.push({x:t.x,z:t.z,y:0,sx:t.sx*.64,sz:t.sx*.64,sy:t.sy*1.63,c:0x655242,r:t.r});
    add(close?oak.geo:oak.far,mats.oak,trees,close&&!eco);
    add(geos.crownLo,mats.crown,plants);
    add(geos.trunk,mats.trunk,trunks);
    g.userData={n,level,parallel:cars.length};return g;
  }
  function remove(id){
    const g=active.get(id);if(!g)return;
    g.traverse(o=>{if(o.isInstancedMesh)o.dispose()});
    root.remove(g);active.delete(id);
  }
  let settled=null;
  async function update(x,z,r){
    if(document.hidden||running||!files)return;
    if(settled&&Math.abs(settled.x-x)<8&&Math.abs(settled.z-z)<8&&Math.abs(settled.r-r)<4&&
      [1000,1850,2050,5900,6300,6500,17000,35000].every(limit=>(settled.r<limit)===(r<limit)))return;
    settled=null;
    running=true;
    try{
      const work=[],keep=new Set();
      const radius=eco?2250:3650;
      if(r<17000)for(let i=Math.floor(x/1000)-5;i<=Math.floor(x/1000)+5;i++)
      for(let j=Math.floor(z/1000)-5;j<=Math.floor(z/1000)+5;j++){
        const dd=Math.hypot(x-i*1000-500,z-j*1000-500),id=i+'_'+j;
        const old=active.get(id)?.userData.level??-2;
        if(dd>radius+(old>=0?160:0)||!available(Math.floor(i/4)+'_'+Math.floor(j/4)))continue;
        const level=r>=6500?-1:dd<(eco?710:920)+(old===2?145:0)&&r<1850+(old===2?200:0)?2:dd<(eco?1300:1800)+(old>=1?190:0)&&r<5900+(old>=1?400:0)?1:0;
        keep.add(id);
        if(active.get(id)?.userData.level!==level)work.push({dd,i,j,id,level});
      }
      for(const [id] of active)if(!keep.has(id))remove(id);
      const t=performance.now();
      for(const {i,j,id,level} of work.sort((a,b)=>a.dd-b.dd).slice(0,6)){
        const rows=await get(i,j);
        if(!available(Math.floor(i/4)+'_'+Math.floor(j/4)))continue;
        const index=level===2&&rows.length&&localTile?
          streetIndex(await localTile(Math.floor(i/4)+'_'+Math.floor(j/4))):null;
        const group=build(rows,level,index);remove(id);active.set(id,group);root.add(group);
        if(performance.now()-t>16)break;
      }
      const more=await overview(x,z,r,available,(i,j)=>get(i*4,j*4,true),active);
      if(!more&&!work.length&&!failed.size)settled={x,z,r};
      stats.parallel=0;for(const g of active.values())stats.parallel+=g.userData.parallel;
      stats.loaded=active.size;stats.drawn=[...active.values()].reduce((a,g)=>a+g.userData.n,0);
    }finally{running=false}
  }
  function light(night){
    porch.opacity=night*.26;
    porchBulb.color.setRGB(.34+night*2,.28+night*1.52,.16+night*.88);
  }
  return {available,update,stats,light};
}
