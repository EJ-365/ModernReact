export function setupGuide(city,id,hideGeo,promptGeo){
  const el=id=>document.getElementById(id), body=document.body;
  const root=el('tourRoot'), card=el('tourCard'), spot=el('tourSpot'), next=el('tourNext');
  const key='liveTrafficSim.tour.v5.'+(id||'houston');
  const left=el('cityScroll'),right=el('controlScroll');
  right.insertAdjacentHTML('beforeend','<div class="grp" id="tourReplayGrp"><p id="mobileTraffic">Traffic slowdowns<br><b id="mobileHotTxt">Waiting for traffic data</b></p><button type="button" class="btn" id="tourReplayPanel" style="width:100%">Replay app guide</button></div>');
  const steps=[
    ['Map','Explore '+city,'Drag to rotate, right-drag to pan and scroll to zoom. On touchscreens, pinch to zoom and use two fingers to pan.'],
    ['Traffic','Find slow roads','Open Traffic for the latest congestion summary. Look for the road, direction and speed. Simulated slowdowns are labeled separately from traffic reports.','#hotRow','#mMoreFab'],
    ['Explore','Choose a destination','In Explore, choose your starting point and destination. Compare estimated drive times in the route planner.','#routeFrom','#mGoFab'],
    ['Tours','Pick how you travel','Choose By car, By plane, On foot or Bicycle. On a bike, open Rider & pace to choose a frame, rim color or rear rack.','#tourVeh','#mGoFab'],
    ['Flights','Look up aircraft','Enter a flight number or callsign in Flights and choose Track. Follow nearby planes in 3D or check their worldwide position on the tracking map.','#mTabs [data-tab=live]','#mLiveFab'],
    ['Map tools','Keep the view clear','Use the grid button to open or tuck away the map tools, including location and ambient sound.','#toolsToggle','#toolsToggle'],
    ['Settings','Ready to explore','Find Replay app guide in Settings whenever you want a refresher.','#tourReplayPanel','#mMoreFab']
  ];
  let state,index,timer;
  const section=page=>document.querySelector('#citySections [data-page="'+page+'"]')?.click();
  function position(){
    if(!state)return;
    const mobile=window.htsMobile?.isMobile(),selector=steps[index][mobile?4:3];
    const target=selector&&document.querySelector(selector);
    target?.scrollIntoView({block:'nearest',behavior:'instant'});
    const r=target?.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;
    let x=(innerWidth-w)/2,y=(innerHeight-h)/2;
    const visible=r?.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight;
    spot.hidden=!visible;
    el('tourScrim').style.opacity=visible?'0':'1';
    if(visible){
      Object.assign(spot.style,{left:r.left-5+'px',top:r.top-5+'px',width:r.width+10+'px',height:r.height+10+'px'});
      if(r.right+w+36<innerWidth)x=r.right+22;
      else if(r.left>w+36)x=r.left-w-22;
      else y=r.top>innerHeight-r.bottom?r.top-h-20:r.bottom+20;
    }
    card.style.left=Math.max(12,Math.min(innerWidth-w-12,x))+'px';
    card.style.top=Math.max(12,Math.min(innerHeight-h-12,y))+'px';
  }
  function show(){
    const [label,title,copy]=steps[index],last=index===steps.length-1;
    if(!window.htsMobile?.isMobile()){
      body.classList.remove('left-collapsed','right-collapsed');
      if(index===1)section('roads');
      if(index>=2)window.htsMobile?.setTab(last?'more':'go');
    }
    el('tourKicker').textContent=label;
    el('tourTitle').textContent=title;
    el("tourBody").textContent=index===1&&window.htsMobile?.isMobile()?"Open Settings and scroll to Traffic slowdowns for a text summary of slow roads.":copy;
    el('tourStep').textContent=(index+1)+' / '+steps.length;
    el('tourDots').innerHTML=steps.map((_,i)=>i<=index?'<i class="on"></i>':'<i></i>').join('');
    el('tourBack').hidden=!index;
    el('tourSkip').hidden=last;
    next.textContent=last?'Explore':index?'Next':'Show me';
    next.focus({preventScroll:true});
    position();clearTimeout(timer);timer=setTimeout(position,400);
  }
  function finish(){
    if(!state)return;
    const saved=state;state=null;clearTimeout(timer);
    root.classList.remove('on');
    window.htsMobile?.setTab(saved.tab);section(saved.page);
    for(const side of ['left','right'])body.classList.toggle(side+'-collapsed',saved[side]);
    left.scrollTop=saved.l;right.scrollTop=saved.r;
    if(card.contains(document.activeElement))document.activeElement.blur();
    saved.focus?.focus({preventScroll:true});
    root.setAttribute('aria-hidden','true');
    try{localStorage.setItem(key,'1')}catch{}
    if(!saved.force)promptGeo();
  }
  function start(force){
    if(state)return;
    let seen=false;
    try{seen=localStorage.getItem(key)==='1'}catch{}
    if(!force&&seen){promptGeo();return}
    state={force,focus:document.activeElement,tab:right.dataset.current||'go',page:el('leftCol').dataset.section||'roads',
      l:left.scrollTop,r:right.scrollTop,left:body.classList.contains('left-collapsed'),right:body.classList.contains('right-collapsed')};
    hideGeo();index=0;root.classList.add('on');root.setAttribute('aria-hidden','false');show();
  }
  next.onclick=()=>index===steps.length-1?finish():(index++,show());
  el('tourBack').onclick=()=>{if(index){index--;show()}};
  el('tourSkip').onclick=finish;
  el('tourReplay').style.display='inline';
  for(const name of ['tourReplay','tourReplayPanel','tourReplayMobile'])el(name).onclick=()=>start(true);
  window.addEventListener('resize',position);
  window.addEventListener('keydown',e=>{
    if(!state)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape')finish();
    else if(e.key==='ArrowRight')next.click();
    else if(e.key==='ArrowLeft')el('tourBack').click();
    else if(e.key==='Tab'){
      const buttons=[...card.querySelectorAll('button:not([hidden])')];
      buttons[(buttons.indexOf(document.activeElement)+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus();
    }else return;
    e.preventDefault();
  },true);
  return start;
}
