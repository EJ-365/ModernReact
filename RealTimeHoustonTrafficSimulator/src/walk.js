import {activeSeconds} from './core/arrival.js';
import {bikeLight} from './bike-light.js';
import {rideDisplay} from './ride-display.js';
import {bicycle} from './cycle.js';
import {guideLine} from './foot-guide.js';
import {walkDrone,dockWalkMenu} from './walk-camera.js';
import * as T from 'three';
import {people,pedestrian} from './people.js';

export function nearestWalk(roads,p,radius){
  let best=null,dist=radius;
  for(const c of roads){
    if(c.sign<0||!c.f.walks||c.x0>p.x+dist+30||c.x1<p.x-dist-30||c.z0>p.z+dist+30||c.z1<p.z-dist-30)continue;
    for(const a of c.f.walks)for(let i=3;i<a.length;i+=3){
      const x=a[i-3],z=a[i-1],dx=a[i]-x,dz=a[i+2]-z,l=dx*dx+dz*dz;
      if(l<.01)continue;
      const t=T.MathUtils.clamp(((p.x-x)*dx+(p.z-z)*dz)/l,0,1);
      const d=Math.hypot(x+dx*t-p.x,z+dz*t-p.z);
      if(d<dist){
        dist=d;
        const dir=i===a.length-3&&t>.6?-3:3;
        best={c,a,i:dir>0?i:i-3,dir,pos:new T.Vector3(x+dx*t,T.MathUtils.lerp(a[i-2],a[i+1],t),z+dz*t)};
      }
    }
  }
  return best;
}

// Prefer the same corner. Never jump between parallel roads or cut across a junction.
export function nextWalk(roads,path,p,turn){
  const node=path.dir>0?path.c.to:path.c.from;
  let best=null,score=Infinity;
  for(const c of roads){
    if(c.sign<0||!c.f.walks||c.f===path.c.f||(c.from!==node&&c.to!==node))continue;
    const dir=c.from===node?3:-3;
    for(const a of c.f.walks){
      const i=dir>0?0:a.length-3;
      const d=Math.hypot(a[i]-p.x,a[i+2]-p.z);
      if(d>Math.min(25,path.c.hw+c.hw+9)||Math.abs(a[i+1]-p.y)>.6)continue;
      const dx=a[i+dir]-a[i],dz=a[i+dir+2]-a[i+2];
      const off=Math.atan2(dx,dz)-path.yaw;
      const cost=d+(turn?12*(1-turn*Math.sin(off)):3*(1-Math.cos(off)));
      if(cost<score){score=cost;best={c,a,i,dir,joining:true};}
    }
  }
  return best;
}
export function createWalk({gps=null,source:sourceName='',cycling=false,scene,camera,cam,camGoal,S,mode,dest,getRoads,getTraffic,music,stop,dests}){
  const prefs={pantsStyle:'jeans',pantsColor:'#253448',shoeStyle:'runner',shoeColor:'#d5d9df',audioStyle:'studio',audioColor:'#407f86',pack:'#33556d',bagStyle:'day',bikeStyle:'road',rim:'#b0bcca',rack:false,frame:'#de6632',helmet:true,shell:'#284153',person:'0',style:'curls',hat:false,phones:false,bag:true,pace:'1.42'};
  try{const old=JSON.parse(localStorage.htsWalker);if(people[old.person])Object.assign(prefs,old);else prefs.pace=old.pace||prefs.pace}catch{}
  const defaults=()=>{const [, ,skin,hair,style,fabric]=people[prefs.person];Object.assign(prefs,{skin,hair,style,fabric})};
  if(!prefs.hair)defaults();
  let model=pedestrian(+prefs.person,prefs.style,{...prefs,helmet:cycling&&prefs.helmet});
  let pedal=cycling?bicycle(model,prefs):null;
  const pace=()=>Number(prefs.pace)*(cycling?3.2:1);
  const near=camera.near,origin=gps||cam.target.clone();
  const source=sourceName||(gps?'GPS':'Map center');
  Object.assign(S,{kind:'walk',mode,phase:'Finding a sidewalk',obj:model.root,view:'walkEye',dest,route:null,odo:0,v:0,keys:{},hd:0});
  S.p.set(origin.x,0,origin.z);scene.add(S.obj);
  const hud=document.createElement('section');hud.id='walkHud';
  hud.innerHTML=`<header title="Drag to move · Double-click to reset"><i aria-hidden="true"></i><b>${cycling?'BICYCLE':'ON FOOT'}</b><span></span><button data-k="reset" title="Reset menu position" aria-label="Reset menu position">↺</button><button data-k="hide" title="Toggle walking menu (H)">Hide</button><button data-k="exit" aria-label="End ${cycling?'ride':'walk'}" >End</button></header>
    <strong>Finding a sidewalk…</strong><p></p><section class="journey" hidden><progress max="1" value="0"></progress><div class="metrics"><label>Trip<b></b></label><label>Left<b></b></label><label>Time left<b></b></label><label>ETA · CT<b></b></label></div><output id="walkGps"></output></section>
    <div class="angles" role="group" aria-label="Walking camera"><button data-k="0">First person</button><button data-k="1">Follow</button><button data-k="2">Front</button><button data-k="3">Free look</button><button data-k="4" title="Drone follow (5)">Drone</button></div>
    ${cycling?'<label>Bike lights <select id="bikeLights"><option value="auto">Auto · dusk</option><option value="on">On</option><option value="off">Off</option></select></label>':''}
    <div class="flight" hidden><label for="walkFlight">Drone follow</label><select id="walkFlight"><option value="cinema">Cinematic</option><option value="trail">Steady</option><option value="orbit">Orbit</option><option value="overhead">Overhead</option></select><button data-k="in" aria-label="Zoom in">+</button><button data-k="out" aria-label="Zoom out">−</button></div>
    <div><button data-k="left" title="Next left (A)">↰ Left</button><button data-k="go"></button><button data-k="reverse" title="Turn around (S)">↶</button><button data-k="right" title="Next right (D)">Right ↱</button></div>
    <details><summary>${cycling?'Rider':'Walker'} &amp; pace</summary>
    <div class="cast"><label>${cycling?'Rider':'Walker'}<select name="person">${people.map(([name,f],i)=>'<option value="'+i+'">'+name+' · '+(f?'Woman':'Man')+'</option>').join('')}</select></label>
    <label>Hair<select name="style"><option value="curls">Curls</option><option value="fade">Fade</option><option value="waves">Waves</option><option value="sweep">Side part</option><option value="pony">Ponytail</option><option value="bun">Bun</option></select></label></div>
    <label>Hair <input type="color" name="hair"></label>
    <fieldset class="outfit"><legend>Outfit</legend>
    <label>Pants<select name="pantsStyle"><option value="jeans">Straight jeans</option><option value="relaxed">Relaxed fit</option><option value="cargo">Cargo pants</option><option value="joggers">Joggers</option></select><input type="color" aria-label="Pants color" name="pantsColor"></label>
    <label>Shoes<select name="shoeStyle"><option value="runner">Running shoes</option><option value="high">High tops</option><option value="slip">Slip-ons</option><option value="boot">Trail boots</option></select><input type="color" aria-label="Shoe color" name="shoeColor"></label>
    <label>Audio<select name="audioStyle"><option value="studio">Over-ear</option><option value="compact">On-ear</option><option value="buds">Earbuds</option></select><input type="color" aria-label="Headphone color" name="audioColor"></label>
    <footer><label><input type="checkbox" name="phones"> Headphones</label><button type="button" data-k="outfit">View outfit</button></footer></fieldset>
    <label>Jacket <input type="color" name="fabric"></label><label>Skin <input type="color" name="skin"></label>
    <label>Bag color <input type="color" name="pack"></label><label>Bag style<select name="bagStyle"><option value="day">Daypack</option><option value="mini">Compact</option><option value="trail">Trail</option></select></label>
    ${cycling?'<fieldset class="outfit bike"><legend>Customize bicycle</legend><label>Style<select name="bikeStyle"><option value="road">Road</option><option value="city">City step-through</option><option value="trail">Trail</option></select></label><label>Frame<input type="color" name="frame"></label><label>Rims<input type="color" name="rim"></label><footer><label><input type="checkbox" name="rack"> Rear rack</label><button type="button" data-k="outfit">View bike</button></footer></fieldset><label>Helmet <input type="checkbox" name="helmet"></label><label>Helmet color<input type="color" name="shell"></label>':'<label>Cap <input type="checkbox" name="hat"></label>'}<label>Backpack <input type="checkbox" name="bag"></label>
    <label>Pace <select name="pace"><option value="1">${cycling?'Cruise':'Stroll'}</option><option value="1.42">${cycling?'Ride':'Walk'}</option><option value="1.85">${cycling?'Sport':'Brisk'}</option></select></label>
    <small>Free look · Drag to orbit · Pinch or scroll to zoom · Right drag to pan · H menu · 1–5 views · Space pause · W ${cycling?'ride':'walk'} · S reverse · A/D next turn</small></details>`;
  document.body.append(hud);
  const q=s=>hud.querySelector(s),fields=[...hud.querySelectorAll('[name]')];
  function dress(){
    if(cycling)model.hat.visible=false;
    for(const f of fields){
      const key=f.type==='checkbox'?'checked':'value',n=f.name;
      f[key]=prefs[n];
      if(n==='helmet')model.fitHelmet(f.checked);
      else if(n==='frame'||n==='shell'||n==='rim')model[n].color.set(f.value);
      else if(n==='bagStyle'){
        const size=f.value==='mini'?.76:f.value==='trail'?1.16:1;
        model.bag.scale.set(size,size,size);
        model.bag.position.set(0,.33*(1-size),.15*(size-1));
      }else if(key==='checked')model[n].visible=f.checked;
      else if(['hair','fabric','skin','pack','pantsColor','shoeColor','audioColor'].includes(n))model[n].color.set(f.value);
    }
  }
  dress();
  for(const f of fields){
    f.oninput=()=>{
      const n=f.name;
      prefs[n]=f.type==='checkbox'?f.checked:f.value;
      if(n==='audioStyle'||n==='audioColor')prefs.phones=true;
      if(['person','style','shoeStyle','pantsStyle','audioStyle','helmet','bikeStyle'].includes(n)){
        if(n==='person')defaults();
        const lastHeight=model.height;scene.remove(S.obj);
        const mats=new Set();
        S.obj.traverse(o=>{o.geometry?.dispose();if(o.material)mats.add(o.material)});
        for(const m of mats)m.dispose();
        model=pedestrian(+prefs.person,prefs.style,{...prefs,helmet:cycling&&prefs.helmet});
        pedal=cycling?bicycle(model,prefs):null;S.obj=model.root;scene.add(S.obj);
        if(view<3)act(n==='shoeStyle'||n==='pantsStyle'||n==='bikeStyle'?'outfit':'portrait');else if(view===3&&n==='person')focus+=1.49*(model.height-lastHeight);
      }
      dress();
      try{localStorage.htsWalker=JSON.stringify(prefs)}catch{}
    };
    f.onchange=()=>f.blur();
  }
  const started=performance.now();
  let route=null,leg=0,arrived=false,shortfall=0;
  const bars=cycling?rideDisplay():null,lights=cycling?bikeLight(scene):null,lighting=q('#bikeLights');
  if(lighting){
    try{const mode=localStorage.htsBikeLights;if(['on','off','auto'].includes(mode))lighting.value=mode}catch{}
    lighting.onchange=()=>{try{localStorage.htsBikeLights=lighting.value}catch{}lighting.blur()};
  }
  let stride=0,effort=0,path,retry=0,turn=0,auto=mode==='tour',view=0,yaw=0,refresh=0;
  const target=new T.Vector3();
  const canvas=document.getElementById('scene'),events=new AbortController();
  const fingers=new Map(),listen={capture:true,signal:events.signal,passive:false};
  const resetDock=dockWalkMenu(hud,events.signal),flight=q('#walkFlight');
  const drone=walkDrone((x,z)=>window.HTS_OSM_CITY?.occupied?.(x,z,.65)||window.footHitsBldg?.(x,z)||window.HTS_LANDMARKS?.occupied?.(x,z,.65));
  try{flight.value=localStorage.htsWalkFlight||'cinema';if(!flight.value)flight.value='cinema'}catch{}
  flight.onchange=()=>{try{localStorage.htsWalkFlight=flight.value}catch{}flight.blur()};
  let offset=0,tilt=0,radius=3,azimuth=0,pan=0,focus=1.08;
  const clamp=T.MathUtils.clamp;
  function zoom(factor){if(view===4)return drone.zoom(factor);radius=clamp(radius*factor,.38,26)}
  function separation(){
    const [a,b]=fingers.values();
    return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  }
  function look(e){
    const prev=fingers.get(e.pointerId);
    if(e.type==='pointerdown'){
      fingers.set(e.pointerId,e);canvas.setPointerCapture(e.pointerId);
    }else if(!prev)return;
    else if(e.type==='pointermove'){
      const dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY;
      const pinch=fingers.size===2&&view>=3,dist=pinch?separation():1;
      fingers.set(e.pointerId,e);
      if(pinch)zoom(dist/separation());
      else if(view===3){
        if(prev.buttons===2||e.shiftKey){
          pan=clamp(pan-dx*radius*.0018,-4,4);
          focus=clamp(focus+dy*radius*.0018,.22,4);
        }else{
          azimuth-=dx*.006;tilt=clamp(tilt+dy*.005,-1.2,1.46);
        }
      }else{
        offset+=dx*.006;tilt=clamp(tilt+dy*.005,-.55,.85);
      }
    }else fingers.delete(e.pointerId);
    e.stopImmediatePropagation();
  }
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(type,look,listen);
  for(const type of ['touchstart','touchmove','touchend','wheel','contextmenu'])canvas.addEventListener(type,e=>{
    e.stopImmediatePropagation();e.preventDefault();
    if(type==='wheel'&&view>=3)zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?16:1)*.0014,-.55,.55)));
  },listen);
  let worker,planning=mode==='tour'&&!!dest,failure='',total=0;
  const metrics=hud.querySelectorAll('.metrics b');
  const arrival=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'});
  const stats=q('.journey');
  function finish(data){
    worker?.terminate();worker=null;planning=false;
    if(!data.legs?.length){failure=data.error||'Route unavailable';auto=false;return}
    route=data.legs;total=data.total;shortfall=data.distance;
    for(const l of route)l.to=new T.Vector3().fromArray(l.a,3);
    path=route[0];S.p.fromArray(path.a);yaw=path.bearing;refresh=0;
  }
  if(planning){
    q('strong').textContent='Planning from '+source;
    q('p').textContent='Finding connected streets to '+dest.n;
    try{
      worker=new Worker(new URL('./active-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=e=>finish(e.data);
      worker.onerror=()=>finish({error:'Could not load the street planner'});
      worker.postMessage({start:{x:S.p.x,z:S.p.z},goal:{x:dest.x,z:dest.z},base:new URL('/data/houston/',location.href).href});
    }catch{finish({error:'Street planner unavailable'})}
  }
  function act(k){
    if(k==='reset')return resetDock();
    if(k==='in'||k==='out')return drone.zoom(k==='in'?.8:1.25);
    if(k==='4'){view=4;drone.reset()}
    if(k==='hide'){
      const hidden=hud.classList.toggle('folded');
      q('[data-k=hide]').textContent=hidden?(cycling?'Show ride':'Show walk'):'Hide';
      q('[data-k=hide]').setAttribute('aria-expanded',String(!hidden));
      return;
    }
    if(k==='3'||k==='portrait'){
      azimuth=yaw+(k==='portrait'?.24:view===2?0:Math.PI);
      view=3;radius=k==='portrait'?.73:3.4;focus=k==='portrait'?model.height*1.49:1.08;pan=0;tilt=.12;
    }
    if(k==='outfit'){
      azimuth=yaw+(cycling?1.14:.55);view=3;radius=cycling?3.25:2.52;focus=.88;pan=0;tilt=.07;
    }
    if(k==='exit')return stop();
    if(route&&['left','right','reverse'].includes(k)&&path.joining)return;
    if(route&&((arrived&&['go','resume'].includes(k))||['left','right','reverse'].includes(k))){
      route=null;path=null;arrived=false;retry=0;stats.hidden=true;
    }
    if(k==='go')auto=!auto;
    if(k==='resume')auto=true;
    if(k==='left'||k==='right')turn=k==='left'?1:-1;
    if(k==='reverse'&&path&&!path.joining){path.i=T.MathUtils.clamp(path.i-path.dir,0,path.a.length-3);path.dir*=-1;turn=0;}
    if(['0','1','2'].includes(k)){view=+k;offset=tilt=0;}
    q('.flight').hidden=view!==4;
    S.view=['walkEye','walkFollow','walkFront','walkFree','walkDrone'][view];
    hud.querySelectorAll('.angles button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===String(view))));
    q('[data-k=go]').textContent=auto?'Pause':cycling?'Ride':'Walk';
    refresh=0;
  }
  hud.querySelector('header').addEventListener('touchend',e=>{
    const b=e.target.closest('button');if(b&&e.cancelable){e.preventDefault();b.click()}
  },{passive:false});
  hud.onclick=e=>{if(e.target.dataset.k){e.target.blur();act(e.target.dataset.k)}};
  act('0');
  music.showTourPanel(true);music.setOn(true);
  function key(e){
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    const k={Digit1:'0',Digit2:'1',Digit3:'2',Digit4:'3',Digit5:'4',KeyH:'hide',KeyW:'resume',KeyS:'reverse',KeyA:'left',KeyD:'right',Space:'go'}[e.code];
    if(k){act(k);e.preventDefault();e.stopImmediatePropagation();}
  }
  function update(dt){
    const elapsed=(performance.now()-started)/1000;
    dt=document.hidden?0:Math.min(.25,Math.max(0,Number.isFinite(dt)?dt:.05));refresh-=dt;
    const p=S.p,traffic=getTraffic(),roads=traffic?.carriageways||[];
    cam.target.copy(p);camGoal.target.copy(p);cam.radius=camGoal.radius=6;
    if(planning||failure||!path){lights?.update(null);bars?.update(false)}
    if(planning||failure){
      S.obj.visible=false;
      if(failure){q('strong').textContent=failure;q('p').textContent='End this trip and try another destination.'}
      else if(elapsed>60)finish({error:'Street data timed out'});
      return;
    }
    if(!path&&elapsed>=retry){
      retry=elapsed+.9;getRoads()?.update(p.x,p.z,0)?.catch(()=>{});
      path=nearestWalk(roads,p,180);
      if(path){p.copy(path.pos);yaw=Math.atan2(path.a[path.i]-p.x,path.a[path.i+2]-p.z);refresh=0}
      else if(elapsed>5){q('strong').textContent='Looking for nearby sidewalks';q('p').textContent='No path loaded within 180 m of '+source}
    }
    S.obj.visible=!!path&&view!==0;
    if(!path){camera.position.set(p.x,75,p.z+55);camera.lookAt(p);return;}
    if(route&&elapsed>=retry){retry=elapsed+.8;getRoads()?.update(p.x,p.z,0)?.catch(()=>{})}
    const {a,i}=path;
    if(route)target.copy(path.to);else target.fromArray(a,i);
    const gap=p.distanceTo(target);
    const grade=(target.y-p.y)/Math.max(.1,Math.hypot(target.x-p.x,target.z-p.z));
    if(gap>.001)path.yaw=Math.atan2(target.x-p.x,target.z-p.z);
    let wait=false;
    if(path.joining&&gap>1){
      for(const c of traffic?.nearby?.(p.x,p.z,55)||[])for(const lane of c.lanes||[])for(const car of lane){
        const dx=car._px-p.x,dz=car._pz-p.z;
        if(Math.abs(car._py-p.y)>2)continue;
        const ahead=dx*Math.sin(path.yaw)+dz*Math.cos(path.yaw);
        const lateral=Math.abs(dx*Math.cos(path.yaw)-dz*Math.sin(path.yaw));
        if(ahead>-.5&&ahead<gap+1&&lateral<3+(car.v||0)*1.8&&dx*car._fx+dz*car._fz<2)wait=true;
      }
    }
    const desired=auto&&!wait?pace():0;
    S.v=cycling&&desired?S.v+Math.max(-3*dt,Math.min(1.65*dt,desired-S.v)):desired;
    S.phase=arrived?(shortfall>35?'Route end':'Arrived'):wait?'Waiting for traffic':auto?(cycling?'Cycling':'Walking'):'Paused';
    const step=Math.min(gap,S.v*dt);
    if(gap>0)p.lerp(target,step/gap);
    S.odo+=step;
    if(gap-step<.001&&auto&&route){
      refresh=0;
      if(leg+1<route.length){path=route[++leg]}
      else {arrived=true;auto=false;S.v=0;S.phase=shortfall>35?'Route end':'Arrived';q('[data-k=go]').textContent='Explore'}
    }else if(gap-step<.001&&auto){
      path.joining=false;
      if(i+path.dir>=0&&i+path.dir<a.length)path.i+=path.dir;
      else{
        const next=nextWalk(roads,path,p,turn);
        if(next)path=next;
        else {path.dir*=-1;path.i+=path.dir;}
        turn=0;
      }
    }
    const heading=path.yaw??yaw,d=heading-yaw;
    yaw+=Math.atan2(Math.sin(d),Math.cos(d))*(1-Math.exp(-dt*6));
    S.hd=yaw;S.obj.position.copy(p);S.obj.rotation.y=yaw;
    stride=(stride+step/(1.24*model.height))%1;
    const t=stride*2*Math.PI;
    effort+=(Math.min(1,S.v)-effort)*(1-Math.exp(-dt*14));
    lights?.update(p,yaw,lighting?.value,window._nightF||0,S.v,dt,grade);
    bars?.update(view===0&&Math.abs(offset)<.95,dt>0?step/dt:0,t,offset);
    if(pedal)pedal(S.odo,window._nightF||0);else model.animate(t,effort,elapsed,window._nightF??window._htsNightF??0);
    if(!fingers.size&&auto&&view!==3){offset=Math.atan2(Math.sin(offset),Math.cos(offset))*Math.exp(-dt*1.65);tilt*=Math.exp(-dt*1.65);}
    if(view===4){
      drone.frame(camera,p,yaw,dt,flight.value,S.v>0);
    }else if(view===3){
      const x=Math.sin(azimuth),z=Math.cos(azimuth),r=radius*Math.cos(tilt);
      const cx=p.x+pan*z,cz=p.z-pan*x;
      camera.position.set(cx+r*x,p.y+Math.max(.2,focus+radius*Math.sin(tilt)),cz+r*z);
      camera.lookAt(cx,p.y+focus,cz);
    }else{
      const x=Math.sin(yaw+offset),z=Math.cos(yaw+offset),r=[0,-3.65,2.38][view],eye=cycling?1.58:model.height*1.61;
      camera.position.set(p.x+r*x,p.y+(view?1.85+tilt*1.5:eye+.004*effort*Math.cos(2*t)),p.z+r*z);
      camera.lookAt(p.x+(view?0:5*x),p.y+(view?1.04:eye-.1+tilt*5),p.z+(view?0:5*z));
    }
    camera.userData.tourNearT=performance.now();
    if(camera.near!==.15){camera.near=.15;camera.updateProjectionMatrix();}
    if(refresh<=0){
      refresh=.35;
      let nearest='',range=1500;
      for(const l of dests){
        const dist=Math.hypot(l.x-p.x,l.z-p.z);
        if(dist<range){range=dist;nearest=l.n;}
      }
      S.roadName=path.c.name||'Neighborhood sidewalk';
      q('strong').textContent=S.roadName;
      q('span').textContent=S.phase+' · '+(route?(S.v*2.23694).toFixed(1)+' mph':(S.odo/1609.344).toFixed(2)+' mi');
      stats.hidden=!route;
      if(route){
        const gap=p.distanceTo(path.to),left=arrived?0:Math.max(0,path.remaining-path.len+gap);
        const secs=activeSeconds(left,pace(),S.v,cycling);
        const mins=Math.ceil(secs/60);
        q('progress').value=1-left/total;
        metrics[0].textContent=(S.odo/1609.344).toFixed(2)+' mi';
        metrics[1].textContent=(left/1609.344).toFixed(2)+' mi';
        metrics[2].textContent=secs<60?Math.ceil(secs)+' sec':mins>=60?Math.floor(mins/60)+'h '+mins%60+'m':mins+' min';
        metrics[3].textContent=arrived?'Here':!auto?'Paused':wait?'Traffic':arrival.format(Date.now()+secs*1000);
        q('#walkGps').textContent=arrived?'Route end · '+Math.round(shortfall*3.28)+' ft from pin':guideLine(route,leg,gap,pace(),!auto).split(' · ')[0];
        q('p').textContent=source+' → '+dest.n+' · '+(total/1609.344).toFixed(2)+' mi'+(shortfall>35?' · ends '+Math.round(shortfall*3.28)+' ft away':'')+(path.side?'':' · roadside');
        return;
      }
      q('p').textContent=elapsed<12?source:turn?'Next available '+(turn===1?'left':'right'):nearest?nearest+' · '+Math.round(range)+' m away':'Exploring Houston';
    }
  }
  return {key,update,dispose(){lights?.dispose();bars?.remove();worker?.terminate();events.abort();hud.remove();camera.near=near;camera.updateProjectionMatrix();S.keys={};S.view='chase';}};
}
