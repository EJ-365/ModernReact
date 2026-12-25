import {formation,houstonNow,newYearText} from './holiday-lights.js';

const PREVIEW_SHELLS=[
 {name:'kamuro',x:48,y:84,color:'#ffb347',core:'#fff1d0'},
 {name:'horsetail',x:145,y:72,color:'#ff6a14',core:'#ffb347'},
 {name:'dahlia',x:242,y:88,color:'#d81c10',core:'#1f4fe0'},
 {name:'brocade',x:339,y:72,color:'#ffb347',core:'#fff1d0'},
 {name:'pistil',x:436,y:86,color:'#1f4fe0',core:'#d81c10'},
 {name:'salute',x:533,y:72,color:'#fff1d0',core:'#ff6a14'}
];
const TAU=Math.PI*2;

function drawFireworkPreview(x,t){
 for(let j=0;j<PREVIEW_SHELLS.length;j++){
   const shell=PREVIEW_SHELLS[j],age=(t+j*.76)%4.56;
   const fade=Math.min(1,age*4)*Math.max(0,1-age/4.56);
   const radius=4+34*(1-Math.exp(-age*1.65));
   const count=shell.name==='salute'?18:shell.name==='brocade'?46:36;
   x.save();x.globalAlpha=fade;x.shadowColor=shell.color;x.shadowBlur=12;x.lineWidth=2.2;
   for(let k=0;k<count;k++){
     const angle=k/count*TAU,dx=Math.cos(angle),dy=Math.sin(angle);
     let px=dx*radius,py=dy*radius,color=shell.color,tail=7;
     if(shell.name==='kamuro'){
       const r=radius*(.68+.22*Math.sin(k*1.81));
       const drop=age*age*1.15*(.35+.65*Math.abs(dy));
       px=dx*r;py=dy*r+drop;tail=9;
     }else if(shell.name==='horsetail'){
       const down=.18+Math.abs(dy)*.75,r=radius*(.4+.5*Math.abs(dy));
       px=dx*r;py=down*r+age*age*.65*(.4+Math.abs(dy));tail=8;
     }else if(shell.name==='dahlia'){
       px=dx*radius*(.84+.12*Math.sin(k*12.3+t));py=dy*radius*(.84+.12*Math.sin(k*12.3+t));
       color=k%2?shell.color:shell.core;tail=10;
     }else if(shell.name==='brocade'){
       const r=radius*(.7+.27*Math.abs(Math.sin(k*7.9+t*2)));
       px=dx*r;py=dy*r;color=k%3?shell.color:shell.core;tail=8;
     }else if(shell.name==='pistil'){
       color=k%2?shell.color:shell.core;
     }else if(shell.name==='salute'){
       px=dx*radius*.55;py=dy*radius*.55;tail=4;
     }
     const r=Math.hypot(px,py),tailScale=Math.max(0,r-tail)/Math.max(1,r);
     x.strokeStyle=color;x.beginPath();x.moveTo(shell.x+px*tailScale,shell.y+py*tailScale);x.lineTo(shell.x+px,shell.y+py);x.stroke();
     x.fillStyle=color;x.beginPath();x.arc(px+shell.x,py+shell.y,2.7,0,TAU);x.fill();
   }
   if(shell.name==='pistil'){
     x.fillStyle=shell.core;x.shadowColor=shell.core;
     for(let k=0;k<16;k++){
       const a=k/16*TAU,r=radius*.4;
       x.beginPath();x.arc(shell.x+Math.cos(a)*r,shell.y+Math.sin(a)*r,2.8,0,TAU);x.fill();
     }
   }
   if(shell.name==='salute'&&age<.8){
     x.globalAlpha=fade*(1-age/.8);x.fillStyle='#fff';x.shadowColor='#fff';x.shadowBlur=20;
     x.beginPath();x.arc(shell.x,shell.y,Math.max(1,10*(1-age/.8)),0,TAU);x.fill();
   }
   x.restore();
 }
}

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
   if(pick==='christmas'){
     const palette=['#d81c10','#14a83a','#ffb347','#1f4fe0','#fff1d0','#ff6a14'];
     for(let strand=0;strand<5;strand++){
       const baseY=54+strand*31,droop=19;
       x.globalAlpha=1;x.shadowBlur=0;
       x.beginPath();x.moveTo(24,baseY);x.quadraticCurveTo(290,baseY+droop,556,baseY);
       x.strokeStyle='rgba(190,205,220,.58)';x.lineWidth=1.5;x.stroke();
       for(let bulb=0;bulb<24;bulb++){
         const u=bulb/23,px=24+532*u,py=baseY+droop*(1-(2*u-1)**2),color=palette[(bulb+strand*3)%palette.length];
         x.globalAlpha=.66+.34*Math.pow(Math.sin(t*1.1+bulb*.55+strand*.8),2);
         x.shadowColor=color;x.shadowBlur=12;x.fillStyle=color;
         x.beginPath();x.arc(px,py,3.1,0,Math.PI*2);x.fill();
       }
     }
     x.globalAlpha=1;x.shadowBlur=0;
   }else if(pick==='fireworks'){
     drawFireworkPreview(x,t);
   }else{
     for(const [a,b,c,color] of points){x.fillStyle=color;x.fillRect(289+a*150,112-b*150,3,3)}
     for(let j=0;j<4;j++){
       const age=(t+j*.84)%3.36,rad=(1-Math.exp(-age*2.6))*55;
       x.globalAlpha=Math.max(0,1-age/2.5);x.fillStyle=colors[j%3];
       for(let k=0;k<48;k++)x.fillRect((j%2?496:76)+Math.sin(k*2.4)*rad,60+j*36+Math.cos(k*2.4)*rad+age*age*6,3,3);
     }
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
