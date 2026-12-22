import {Vector3} from 'three';

export function overview(blend,radius,height,scale){
 return blend>.8&&radius>6800*scale&&height>2500*scale;
}
export function selectHotspots(rows,project,w,h){
 const picks=[];
 for(const row of rows){
   if(!(row.cong>=.52))continue;
   const p=project(row.hs);
   if(!p||p.x<20||p.x>w-20||p.y<45||p.y>h-45)continue;
   if(picks.some(other=>Math.hypot(other.x-p.x,other.y-p.y)<82))continue;
   picks.push({x:p.x,y:p.y,row});
   if(picks.length===(w<600?2:3))break;
 }
 return picks;
}
export function createHotspotLayer(places,read){
 const rows=places.map(hs=>({hs,cong:0,live:false}));
 const toggle=document.getElementById('hotspotToggle');
 const layer=document.createElement('div');layer.id='mapHotspots';layer.hidden=true;
 document.body.append(layer);
 const dots=Array.from({length:3},()=>{
   const el=document.createElement('i');el.hidden=true;layer.append(el);return el;
 });
 let enabled=false,next=0,idx=0,paint=0,ranked=[],worst=null;
 try{enabled=localStorage.getItem('hts-hotspots')==='1'}catch{}
 function sync(){
   toggle.setAttribute('aria-pressed',String(enabled));
   toggle.title=enabled?'Hide traffic hotspots':'Show traffic hotspots on the regional map';
   if(!enabled)layer.hidden=true;
 }
 sync();
 toggle.addEventListener('click',()=>{
   enabled=!enabled;sync();
   try{localStorage.setItem('hts-hotspots',enabled?'1':'0')}catch{}
 });
 const v=new Vector3();
 return {
   sample(now){
     if(now>=next&&rows.length){
       const row=rows[idx],info=read(row.hs);
       row.live=info.live;row.cong=info.cong;
       next=now+2000/rows.length;
       idx=(idx+1)%rows.length;
       if(!idx||!ranked.length){
         ranked=rows.slice().sort((a,b)=>b.cong-a.cong);
         worst=ranked[0];
       }
     }
     return worst;
   },
   draw(now,camera,allow){
     if(!enabled||!allow||document.body.matches('.photo-mode,.hts-world,.tour-on')){
       if(!layer.hidden)layer.hidden=true;
       return;
     }
     if(!layer.hidden&&now<paint)return;
     paint=now+80;
     const picks=selectHotspots(ranked,hs=>{
       v.set(hs.x,3,hs.z).project(camera);
       if(v.z< -1||v.z>1)return null;
       return {x:(1+v.x)*innerWidth/2,y:(1-v.y)*innerHeight/2};
     },innerWidth,innerHeight);
     dots.forEach((el,i)=>{
       const p=picks[i];el.hidden=!p;if(!p)return;
       el.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y)+'px)';
       const jam=p.row.cong>=.72;
       el.className=jam?'jam':'heavy';
       el.setAttribute('aria-label',p.row.hs.name+(jam?' jammed':' heavy')+(p.row.live?' corridor estimate':' modeled'));
     });
     layer.hidden=false;
   }
 };
}
