import {freightAt,sugarLandMovements} from './freight.js';
import {railClock,railRoute} from './rail-motion.js';
import * as T from 'three';
import feed from './metro.json' with {type:'json'};

// Distances along agency shapes are metres. Ease into and out of each stop.
export function distanceAt(stops,times,t){
  if(t<times[0]||t>times.at(-1))return null;
  let i=1;
  while(i<times.length-1&&t>times[i])i++;
  const dwell=i===1?0:14, duration=times[i]-times[i-1]-dwell;
  const s=Math.max(0,t-times[i-1]-dwell),a=Math.min(14,duration*.25);
  const d=s<a?s*s/(2*a):s>duration-a?duration-a-(duration-s)**2/(2*a):s-a/2;
  return stops[i-1][0]+(stops[i][0]-stops[i-1][0])*d/(duration-a);
}
const colors={7:0xd82a39,8:0x00875e,9:0x8948ba};
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Chicago',hour:'2-digit',hourCycle:'h23'});
const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
export function service(date){
  return feed.days[date.toISOString().slice(0,10).replaceAll('-','')]||[5,6,6,6,6,6,4][date.getUTCDay()];
}
function pose(path,d){
  let l=0,r=path.length-1;
  while(r-l>1){const m=(l+r)>>1;if(path[m].d<d)l=m;else r=m}
  const a=path[l],b=path[r],u=(d-a.d)/(b.d-a.d||1);
  return {x:a.x+u*(b.x-a.x),z:a.z+u*(b.z-a.z)};
}
export function createMetro(scene,project){
  const root=new T.Group();root.name='Houston METRORail · schedule simulation';scene.add(root);
  const routes=Object.entries(feed.runs).map(([id,r])=>({...railRoute(r,project),id}));
  let preview=railClock(),wasLive=false;
  const cube=new T.BoxGeometry(),flat=new T.MeshLambertMaterial(),lit=new T.MeshBasicMaterial({toneMapped:false});
  const obj=new T.Object3D(),color=new T.Color();
  function batch(size,mat,moving=false){
    const mesh=new T.InstancedMesh(cube,mat,size);
    mesh.count=0;root.add(mesh);
    if(moving){mesh.frustumCulled=false;mesh.userData.noCull=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)}
    return mesh;
  }
  const tracks=batch(6000,flat),units=batch(4096,flat,true),lights=batch(2048,lit,true);
  let x,z,tx,tz;
  function frame(a,b){
    const len=Math.hypot(b.x-a.x,b.z-a.z)||1;
    tx=(b.x-a.x)/len;tz=(b.z-a.z)/len;x=(a.x+b.x)/2;z=(a.z+b.z)/2;
    obj.rotation.y=Math.atan2(tx,tz);return len;
  }
  function box(m,side,y,f,w,h,len,tint){
    const i=m.count++;
    obj.position.set(x-tz*side+tx*f,y,z+tx*side+tz*f);
    obj.scale.set(w,h,len);obj.updateMatrix();
    m.setMatrixAt(i,obj.matrix);m.setColorAt(i,color.setHex(tint));
  }
  const seen=new Set();
  for(const r of routes){
    if(!['288987','288990','289025','289028','289046','289049'].includes(r.id))continue;
    for(let i=1;i<r.path.length;i++){
      const a=r.path[i-1],b=r.path[i];
      if(b.d<=r.stops[0][0]||a.d>=r.stops.at(-1)[0])continue;
      const len=frame(a,b),key=[x,z,tx*4,tz*4].map(Math.round).join();
      if(seen.has(key)||len<.1)continue;
      seen.add(key);
      box(tracks,1.85,.407,0,3.05,.055,len+.1,0x777878);
      for(const s of [1.13,2.57])box(tracks,s,.45,0,.105,.045,len+.12,0x393e43);
    }
    for(const [d] of r.stops){
      frame(pose(r.path,d-7),pose(r.path,d+7));
      const key='platform'+Math.round(x/8)+','+Math.round(z/8)+','+Math.round(tx)+','+Math.round(tz);
      if(seen.has(key))continue;
      seen.add(key);
      box(tracks,4.28,.53,0,1.65,.26,31,0xb3b3ae);
      box(tracks,3.62,.67,0,.23,.025,30,0xe2b84d);
      for(const f of [-5,5])box(tracks,4.84,2,f,.13,2.8,.13,0x475665);
      box(tracks,4.37,3.4,0,1.86,.13,13,0x425568);
      box(tracks,3.46,3.38,0,.09,.22,13,colors[r.line]);
    }
  }
  let stamp='',active=[],lastMinute=-1,baseHour=0;
  function update(hour,offset,night,cam,live,now=Date.now()){
    root.visible=cam.y<3800;
    if(!root.visible)return;
    // Keep subsecond motion smooth even when the HUD clock only refreshes twice per second.
    const minute=Math.floor(now/60000);
    if(live&&minute!==lastMinute){baseHour=Number(clock.format(now))*3600;lastMinute=minute}
    if(wasLive!==live){preview=railClock();wasLive=live}
    const t=live?baseHour+(now%3600000)/1000:preview(hour*3600,offset,now);
    const key=Math.floor(t/60)+':'+offset+':'+Math.floor(now/60000);
    if(key!==stamp){
      stamp=key;active=[];
      const date=new Date(local.format(now)+'T00:00:00Z');
      date.setUTCDate(date.getUTCDate()+offset);
      for(const shift of [0,86400]){
        const code=service(new Date(+date-shift*1000));
        for(const r of routes)for(const times of r.times[code]||[]){
          if(times[0]>t+shift+60)break;
          if(times.at(-1)>=t+shift-60)active.push({r,times,shift});
        }
      }
    }
    units.count=lights.count=0;
    for(const {r,times,shift} of active){
      const d=distanceAt(r.stops,times,t+shift);
      if(d===null)continue;
      const p=pose(r.path,d),dist=(cam.x-p.x)**2+(cam.z-p.z)**2;
      if(dist>4200**2||units.count>4000||lights.count>2000)continue;
      for(const end of [-1,1]){
        frame(pose(r.path,d+end*7-5),pose(r.path,d+end*7+5));
        box(units,1.85,2.13,0,2.61,2.88,13.85,0xdce1e4);
        box(units,1.85,2.53,0,2.65,1.21,13.92,0x21313f);
        box(units,1.85,1.68,0,2.66,.29,13.96,colors[r.line]);
        box(units,1.85,3.72,0,1.92,.34,8,0x868f96);
        box(units,1.85,.69,0,2.25,.47,12,0x262a2e);
        if(dist<1500**2){
          for(const f of [-4,0,4])box(units,1.85,2.17,f,2.68,2.48,1.38,0x8796a1);
          box(units,1.85,2.1,-end*6.93,2.43,2.8,.16,0x30333a);
          box(units,1.85,2.56,end*6.95,2.34,1.25,.10,0x142432);
          box(units,1.85,1.02,end*6.95,2.44,.23,.12,0x313b42);
          box(lights,1.85,3.33,end*6.95,1.14,.11,.09,0xeeb558);
          for(const s of [-.87,.87])box(lights,1.85+s,1.43,end*7,.33,.18,.08,end>0?0xfff2cf:0xdc3724);
          if(night>.25)for(const f of [-5.55,-2,2,5.55])box(lights,1.85,2.62,f,2.665,.75,1.66,0x817969);
        }
      }
    }
    if(live&&sugarLandMovements.length){
      const passage=freightAt(sugarLandMovements,now,project);
      if(passage)for(let i=0;i<18&&units.count<4088;i++){
        const d=passage.d-i*18;
        if(d<8||d>passage.path.at(-1).d-8)continue;
        frame(pose(passage.path,d-8),pose(passage.path,d+8));
        if((x-cam.x)**2+(z-cam.z)**2>4200**2)continue;
        box(units,0,1,0,3,1,17.6,0x33363a);
        box(units,0,2.92,0,2.88,2.93,16.6,i?[0x824330,0x50667a,0x9b9279][i%3]:0xe7ac38);
        if(!i)box(units,0,4.23,5,3,1.27,4.7,0x484e54);
        for(const end of [-1,1])box(units,0,.7,end*5.9,2.6,1,3,0x242427);
      }
    }
    for(const m of [units,lights])if(m.count)for(const a of [m.instanceMatrix,m.instanceColor]){
      a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true;
    }
  }
  return {root,update};
}
