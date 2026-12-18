import * as T from 'three';

export function locationPanel({scene,cam,camGoal,inside,stop,retry}){
  const key='hts.privatePin.v1',box=document.createElement('section');
  box.id='fixPanel';box.hidden=true;
  box.innerHTML=`<div role="status"></div><button data-edit>Set home pin</button><button data-home>View home</button><button data-retry>Retry GPS</button><button data-clear>Remove pin</button><button data-close aria-label="Close location panel">×</button>`;
  const aim=document.createElement('div');aim.id='homeAim';aim.hidden=true;
  document.body.append(box,aim);
  const btn=k=>box.querySelector('[data-'+k+']'),status=box.firstElementChild;
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#ffc367';ctx.strokeStyle='#172033';ctx.lineWidth=5;
  ctx.beginPath();ctx.arc(64,50,44,Math.PI*.8,Math.PI*2.2);ctx.lineTo(64,125);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#172033';ctx.fill(new Path2D('M34 49 L64 23 L94 49 H86 V72 H70 V54 H58 V72 H42 V49Z'));
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const marker=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthTest:false,depthWrite:false,fog:false,toneMapped:false}));
  marker.name='Saved home pin';marker.visible=false;marker.center.set(.5,0);marker.scale.setScalar(10);marker.renderOrder=24;scene.add(marker);
  let saved=null,editing=false,msg='',gps=null;
  function set(point){
    saved=point;marker.visible=!!point;
    if(point)marker.position.set(point.x,.3,point.z);
  }
  try{
    const p=JSON.parse(localStorage.getItem(key));
    if(p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&inside(p))set(p);
  }catch{}
  function draw(){
    aim.hidden=!editing;
    btn('edit').textContent=editing?'Save here':saved?'Move home pin':'Set home pin';
    btn('close').textContent=editing?'Cancel':'×';
    btn('retry').hidden=editing;
    btn('home').hidden=btn('clear').hidden=editing||!saved;
    status.textContent=editing?'Pan until the crosshair is over your house.':msg;
  }
  function show(text){msg=text;box.hidden=false;draw()}
  btn('close').onclick=()=>{editing=false;draw();box.hidden=true};
  btn('retry').onclick=()=>{show('Requesting a fresh location…');retry()};
  btn('home').onclick=()=>{
    stop();camGoal.target.set(saved.x,0,saved.z);camGoal.radius=160;camGoal.phi=.5;
    show('Home pin · saved on this device');
  };
  btn('clear').onclick=()=>{
    try{localStorage.removeItem(key)}catch{return show('Browser storage unavailable.')}
    set(null);show('Home pin removed.');
  };
  btn('edit').onclick=()=>{
    if(!editing){
      stop();camGoal.phi=.13;camGoal.radius=Math.min(360,camGoal.radius);
      editing=true;draw();return;
    }
    const p={x:cam.target.x,z:cam.target.z};
    if(!inside(p)){status.textContent='Move the crosshair inside Greater Houston.';return}
    camGoal.target.copy(cam.target);set(p);editing=false;
    try{localStorage.setItem(key,JSON.stringify(p));show('Home pin saved on this device. GPS stays separate.')}
    catch{show('Storage disabled. Pin set for this session.')}
  };
  const circle=new T.Mesh(new T.RingGeometry(.984,1,128),new T.MeshBasicMaterial({color:0x439efe,side:T.DoubleSide,transparent:true,opacity:.62,depthWrite:false,depthTest:false,fog:false}));
  circle.rotation.x=-Math.PI/2;circle.visible=false;circle.renderOrder=17;scene.add(circle);
  function update(p,acc){
    gps=p&&acc>0?{...p,acc}:null;
    if(gps){circle.position.set(p.x,.35,p.z);circle.scale.setScalar(acc)}
    if(!box.hidden&&msg.startsWith('GPS ±')&&gps)show(label());
  }
  const label=()=>gps?'GPS ±'+Math.ceil(gps.acc)+' m · Blue ring shows estimated accuracy.':'GPS accuracy unavailable.';
  return {show,update,located:()=>show(label()),tick(){
    circle.visible=!!gps&&!editing&&!box.hidden&&gps.acc<5000&&cam.radius<15000;
    if(marker.visible){
      const car=window.HTS_TOUR?.active&&window.HTS_TOUR.state?.kind==='car'?window.HTS_TOUR.state.p:null;
      const d=car?Math.hypot(car.x-marker.position.x,car.z-marker.position.z):cam.radius;
      marker.scale.setScalar(car?Math.min(8,Math.max(.42,d*.021)):Math.min(32,Math.max(.65,cam.radius*.034)));
      marker.material.opacity=car&&d<9?0:1;
    }
  }};
}
