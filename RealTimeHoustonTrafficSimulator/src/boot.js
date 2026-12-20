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
 panel.querySelector('button').onclick=()=>{panel.textContent='Reconnecting to graphics…';start()};
}
async function start(){
 try{await launch()}
 catch(error){
   console.error('[HTS] Startup failed',error);
   const panel=document.getElementById('loading')||document.body.appendChild(document.createElement('div'));
   panel.style.cssText='position:fixed;inset:0;background:#15120f;color:#f4eee8;display:grid;place-content:center;opacity:1;z-index:99999;padding:24px';
   panel.innerHTML='<div class="lcopy" role="alert"><div class="lsign">Houston could not start</div><p>Check your connection and retry with the compatibility engine.</p><button class="btn" type="button">Restart in compatibility mode</button></div>';
   panel.querySelector('button').onclick=()=>{const u=new URL(location.href);u.searchParams.set('engine','js');u.searchParams.set('eco','1');location.replace(u.href)};
 }
}
start();
