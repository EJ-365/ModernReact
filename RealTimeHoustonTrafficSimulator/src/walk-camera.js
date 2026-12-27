import {MathUtils} from 'three';
const {clamp}=MathUtils;
export function walkDrone(blocked){
 let heading=null,angle=0,time=0,reach=2,height=2,probe=0,clear=0,target=1,scale=1;
 return {
   reset(){heading=null;time=0;probe=0;target=scale=1},
   zoom(f){if(f>0)target=clamp(target*f,.23,4200)},
   frame(camera,p,yaw,dt,mode,walking){
     if(heading===null){heading=yaw;angle=yaw+Math.PI;reach=3.7;height=2.1}
     const delta=yaw-heading;
     heading+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-1,1)*(1-Math.exp(-dt*1.85));
     if(walking)time+=dt;
     // Ease across the street, then widen the view as the camera climbs.
     const swing=mode==='cinema'?1.31*Math.sin(time*.164):mode==='orbit'?time*.225:0;
     const wide=mode==='cinema'?.5-.5*Math.cos(time*.235):mode==='orbit'?.5:0;
     const turn=heading+Math.PI+swing-angle;
     angle+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.58,.58)*(1-Math.exp(-dt*2.35));
     scale*=Math.pow(Math.min(target,(camera.far||300000)/18)/scale,1-Math.exp(-dt*5));
     const x=Math.sin(angle),z=Math.cos(angle),distance=(mode==="overhead"?.45:6+6*wide)*scale;
     probe-=dt;
     if(probe<=0){
       probe=.14;clear=Infinity;
       for(let i=1.25;i<Math.min(24,Math.max(reach,distance)+1);i+=.85){
         if(scale<4&&blocked(p.x+x*i,p.z+z*i)){clear=Math.max(.8,i-1);break}
       }
     }
     const ease=1-Math.exp(-dt*2.6);
     reach+= (Math.min(clear,distance)-reach)*(clear<reach?1-Math.exp(-dt*12):ease);
     height+=(Math.max(1.2,(mode==="overhead"?14:3.25+4.3*wide)*scale)-height)*ease;
     camera.position.set(p.x+x*reach,p.y+height,p.z+z*reach);
     const lead=mode==="overhead"?0:Math.min(2.25,reach*.14);
     camera.lookAt(p.x+Math.sin(heading)*lead,p.y+1,p.z+Math.cos(heading)*lead);
   }
 };
}

export function dockWalkMenu(hud,signal){
 const grip=hud.querySelector('header'),key='htsWalkDock';
 let drag=null,anchor=null;
 try{const a=JSON.parse(localStorage.getItem(key));if(a&&Number.isFinite(a.x)&&Number.isFinite(a.y))anchor=a}catch{}
 function place(){
   if(!anchor||!hud.offsetWidth)return;
   hud.style.cssText='right:auto;transform:none;left:'+clamp(anchor.x,6,Math.max(6,innerWidth-hud.offsetWidth-6))+'px;top:'+clamp(anchor.y,6,Math.max(6,innerHeight-hud.offsetHeight-6))+'px';
 }
 function reset(){anchor=null;hud.removeAttribute('style');hud.scrollTop=0;try{localStorage.removeItem(key)}catch{}}
 grip.addEventListener('pointerdown',e=>{
   if(e.button!==0||e.target.closest('button')||drag)return;
   const b=hud.getBoundingClientRect();
   grip.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX-b.left,y:e.clientY-b.top};
   hud.classList.add('moving');e.preventDefault();
 },{signal});
 grip.addEventListener('pointermove',e=>{
   if(drag?.id!==e.pointerId)return;
   anchor={x:e.clientX-drag.x,y:e.clientY-drag.y};place();
 },{signal});
 grip.addEventListener('lostpointercapture',e=>{
   if(drag?.id!==e.pointerId)return;
   drag=null;hud.classList.remove('moving');
   if(anchor)try{localStorage.setItem(key,JSON.stringify(anchor))}catch{}
 },{signal});
 grip.addEventListener('dblclick',e=>{if(!e.target.closest('button'))reset()},{signal});
 window.addEventListener('resize',place,{signal});
 const observer=new ResizeObserver(place);observer.observe(hud);
 signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
 place();return reset;
}
