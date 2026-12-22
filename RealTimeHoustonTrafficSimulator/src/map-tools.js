export function setupMapTools(){
 const dock=document.getElementById('mapTools');
 if(!dock)return;
 const button=dock.querySelector('#toolsToggle'),list=dock.querySelector('#toolList');
 const audio=dock.querySelector('#ambMenu'),ambient=dock.querySelector('#ambBtn');
 const panel=document.getElementById('panel');
 function setOpen(open){
   list.hidden=!open;
   button.setAttribute('aria-expanded',String(open));
   button.title=open?'Hide map tools':'Show map tools';
   button.setAttribute('aria-label',button.title);
   if(!open){audio.hidden=true;ambient.setAttribute('aria-expanded','false')}
 }
 button.addEventListener('click',()=>setOpen(list.hidden));
 document.addEventListener('pointerdown',e=>{
   if(!list.hidden&&!dock.contains(e.target))setOpen(false);
 },true);
 document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||list.hidden)return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!audio.hidden){audio.hidden=true;ambient.setAttribute('aria-expanded','false');ambient.focus()}
   else{setOpen(false);button.focus()}
 },true);
 for(const id of ['worldBtn','locBtn'])dock.querySelector('#'+id).addEventListener('click',()=>setOpen(false));
 let frame;
 function align(){
   frame=0;
   const r=panel?.getBoundingClientRect();
   const shown=innerWidth>760&&r?.width>40&&r.left>0&&r.left<innerWidth&&
     !document.body.matches('.right-collapsed,.tour-on')&&getComputedStyle(panel).visibility!=='hidden';
   dock.style.right=(shown?Math.round(innerWidth-r.left)+12:14)+'px';
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(align)}
 if(panel){
   new ResizeObserver(schedule).observe(panel);
   panel.addEventListener('transitionend',schedule);
 }
 new MutationObserver(()=>{
   if(document.body.matches('.photo-mode,.hts-world'))setOpen(false);
   schedule();
 }).observe(document.body,{attributes:true,attributeFilter:['class']});
 window.addEventListener('resize',schedule);
 setOpen(false);align();
}
