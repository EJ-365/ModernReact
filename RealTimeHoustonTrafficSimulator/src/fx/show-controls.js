import {formation,houstonNow,newYearText} from './holiday-lights.js';

export function attachShows(root,cfg,change){
 const q=s=>root.querySelector(s),canvas=q('#showSample'),hint=q('#celebStatus');
 const msg=q('#celebMsg'),snd=q('#celebSound');
 const modes=[...root.querySelectorAll('[data-mode]')],shows=[...root.querySelectorAll('[data-show]')];
 let pick='christmas',handle=0,started=0,previous=0,code='',points=[];
 const colors=['#ffc071','#85caff','#ff866c'];
 function draw(now){
   if(document.hidden||!canvas.getClientRects().length){handle=0;return}
   handle=requestAnimationFrame(draw);
   if(now-previous<65)return;
   previous=now;
   const t=(now-started)/1000,x=canvas.getContext('2d');
   const key=pick==='newyear'?newYearText(houstonNow(),t):pick;
   if(key!==code){code=key;points=pick==='fireworks'?[]:formation(pick,key).map(([a,b,c,h])=>[a,b,c,'#'+h.toString(16).padStart(6,'0')]);}
   x.clearRect(0,0,580,260);
   const co=Math.cos(t*.18),si=Math.sin(t*.18);
   for(const [a,b,c,color] of points){
     x.fillStyle=color;x.fillRect(289+(pick==='christmas'?a*co-c*si:a)*168,118-b*168,3,3);
   }
   for(let j=0;j<4;j++){
     const age=(t+j*.84)%3.36,rad=(1-Math.exp(-age*2.6))*55;
     x.globalAlpha=Math.max(0,1-age/2.5);x.fillStyle=colors[j%3];
     for(let k=0;k<48;k++)x.fillRect((j%2?496:76)+Math.sin(k*2.4)*rad,60+j*36+Math.cos(k*2.4)*rad+age*age*6,3,3);
   }
   x.globalAlpha=1;x.fillStyle='#ffdc98';x.textAlign='center';x.font='bold 21px system-ui';
   x.fillText(msg.value.trim()||({christmas:'Merry Christmas',newyear:t<10?'Midnight countdown':'Happy New Year',fireworks:'Houston fireworks'})[pick],290,243,540);
 }
 function refresh(){
   const preview=shows.some(b=>b.dataset.show===cfg.mode);
   if(preview)pick=cfg.mode;
   for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===(preview?'preview':cfg.mode)));
   for(const b of shows){
     const on=b.dataset.show===cfg.mode;b.setAttribute('aria-pressed',String(on));
     b.querySelector('b').textContent=on?'Replay':'Play';
   }
   hint.textContent=cfg.mode==='off'?'All celebrations and fireworks are off.':cfg.mode==='auto'?'Shows start automatically on Houston holiday nights.':pick==='fireworks'?'Local fireworks · 75 seconds':'Playing now · Look toward the sky on the map.';
   canvas.hidden=!preview;cancelAnimationFrame(handle);handle=0;
   if(preview){started=performance.now();handle=requestAnimationFrame(draw)}
 }
 function choose(mode){
   cfg.mode=mode==='preview'?pick:mode;
   change('mode');refresh();
 }
 for(const b of modes)b.onclick=()=>choose(b.dataset.mode);
 for(const b of shows)b.onclick=()=>choose(b.dataset.show);
 msg.value=cfg.msg||'';msg.oninput=()=>{cfg.msg=msg.value.slice(0,60);change('message')};
 snd.checked=cfg.sound;snd.onchange=()=>{cfg.sound=snd.checked;change('sound')};
 const resume=()=>{if(!canvas.hidden&&!handle&&!document.hidden)handle=requestAnimationFrame(draw)};
 if(typeof IntersectionObserver!=='undefined')new IntersectionObserver(([v])=>{if(v.isIntersecting)resume()}).observe(canvas);
 document.addEventListener('visibilitychange',resume);
 refresh();return {choose,refresh};
}
