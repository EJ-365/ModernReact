// One small, non-interactive cockpit. No WebGL render target or extra frame loop.
export function rideDisplay(){
 const el=document.createElement('div');
 el.setAttribute('aria-hidden','true');
 el.style.cssText='position:fixed;pointer-events:none;bottom:-2px;left:50%;width:min(91vw,850px,113vh);z-index:2;transform-origin:50% 100%';
 el.hidden=true;
 el.innerHTML='<svg viewBox="0 0 800 170" style="width:100%;display:block"><defs>'+
 '<linearGradient id="barSteel" x2="0" y2="1"><stop stop-color="#151b22"/><stop offset=".24" stop-color="#858d92"/><stop offset=".34" stop-color="#333c45"/><stop offset="1" stop-color="#070b12"/></linearGradient>'+
 '<linearGradient id="glove"><stop stop-color="#101722"/><stop offset=".62" stop-color="#364957"/><stop offset="1" stop-color="#0b131a"/></linearGradient></defs>'+
 [0,1].map(side=>'<g transform="'+(side?'translate(800 0) scale(-1 1)':'')+'">'+
 '<path d="M236 56 Q356 -40 419 170 M194 44 Q284 1 391 155" fill="none" stroke="#14181d" stroke-width="4"/>'+
 '<path d="M400 92 Q324 92 264 57 L101 48 V72 L258 80 Q321 116 400 116Z" fill="url(#barSteel)"/>'+
 '<path d="M223 68 L224 31 L128 20 Q121 24 135 29 L201 38 L211 70Z" fill="#272f39" stroke="#12151a" stroke-width="3"/>'+
 '<path d="M100 48 L193 54" stroke="#14161b" stroke-width="35" stroke-linecap="round"/>'+
 '<path d="M-4 175 L118 72 L163 95 L105 175" fill="url(#glove)"/>'+
 '<path d="M85 98 L101 46 Q105 22 128 26 L172 30 Q188 31 189 48 L196 73 Q194 86 176 77 L154 111Z" fill="url(#glove)" stroke="#111821" stroke-width="3"/>'+
 '<path d="M119 34 L114 55 M139 34 L134 56 M158 36 L155 56 M177 39 L175 53" stroke="#10151b" stroke-width="4"/>'+
 '<path d="M98 86 L152 100" stroke="#dc9d53" stroke-width="5"/><path d="M241 52 L239 81" stroke="#10171d" stroke-width="9"/></g>').join('')+
 '<rect x="385" y="86" width="30" height="100" fill="#14181e"/><rect x="363" y="56" width="74" height="88" rx="14" fill="#10141a" stroke="#434c55" stroke-width="4"/><g text-anchor="middle" fill="#b9f6e8" font-family="system-ui"><rect x="377" y="66" width="46" height="4" rx="2" fill="#344750"/><rect id="rideMeter" x="377" y="66" width="0" height="4" rx="2" fill="#6ef0c3"/><text x="400" y="105" font-weight="bold" font-size="25">0</text><text x="400" y="125" font-size="12" letter-spacing="2">MPH</text></g></svg>';
 document.body.append(el);
 const meter=el.querySelector('#rideMeter'),speed=el.querySelector('text'),still=matchMedia('(prefers-reduced-motion: reduce)');
 let prev;
 return {remove:()=>el.remove(),update(show,v,t,look){
  if(el.hidden===show)el.hidden=!show;
  if(!show)return;
  const mph=Math.round(Math.abs(v)*22.3694)/10;
  if(mph!==prev){speed.textContent=mph.toFixed(1);meter.setAttribute("width",Math.min(46,mph*1.84));prev=mph}
  const sway=still.matches?0:Math.min(1,mph/10);
  el.style.transform='translateX('+(-50-look*44)+'%) translateY('+(sway*Math.cos(2*t)*1.7)+'px) rotate('+(sway*Math.sin(t)*.85)+'deg)';
  el.style.filter='brightness('+(1-(window._nightF||0)*.37-(window._rideRain||0)*.12).toFixed(2)+')';
 }};
}
