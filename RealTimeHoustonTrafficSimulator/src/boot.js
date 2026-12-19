import './three-bridge.js';
import './platform-bridge.js';
import './rain-bridge.js';
import {requestGraphics} from './core/graphics.js';
async function launch(){
 let lite=/Windows/i.test(navigator.userAgent)||/\b(eco|peek)\b/.test(location.search)||
   (navigator.deviceMemory||8)<=4||(navigator.hardwareConcurrency||8)<=4;
 try{lite ||= Date.now()-Number(localStorage.getItem('hts-lowgpu'))<259200000}catch{}
 const canvas=document.getElementById('scene');
 const gl=await requestGraphics(canvas,!lite);
 if(gl){
   canvas.htsContext=gl;
   await import('./app-main.js');
   return;
 }
 try{localStorage.setItem('hts-lowgpu',String(Date.now()))}catch{}
 const panel=document.getElementById('loading');
 panel.style.cssText='display:grid;place-content:center;text-align:center;opacity:1;padding:24px';
 panel.innerHTML='<div class="lcopy"><div class="lsign">3D graphics unavailable</div><p>WebGL 2 could not start. Close other 3D tabs and check browser graphics acceleration.</p><button class="btn" type="button">Retry graphics</button></div>';
 panel.querySelector('button').onclick=()=>{panel.textContent='Reconnecting to graphics…';launch()};
}
launch();
