import {Vector4} from 'three';
// Fixed presets never depend on measured FPS. Limit the back buffer independently
// of the viewport so portrait and ultrawide displays retain their aspect ratio.
export function displayRatio(mode,w,h,dpr,maxEdge,lite=false){
  const pixels=Math.max(1,w*h),edge=Math.max(w,h,1);
  const native=Math.max(1,dpr||1);
  const ratio=mode==='uhd'?3840/edge:mode==='sharp'?Math.max(1.5,native):lite?1:native;
  const budget=mode==='uhd'?8294400:mode==='sharp'?6000000:lite?2400000:5000000;
  return Math.min(ratio,Math.sqrt(budget/pixels),maxEdge/edge);
}

// Render fresh camera sub-frusta. Read each tile before the next clear and
// leave the normal drawing buffer, camera and postprocessing sizes untouched.
export function still(renderer,scene,camera,width){
  const height=width*9/16,src=renderer.domElement;
  const out=document.createElement('canvas');
  out.width=width;out.height=height;
  const ctx=out.getContext('2d',{alpha:false});
  if(!ctx||!src.width||!src.height)throw Error('Cannot allocate photograph');
  const view=camera.clone();
  const tw=Math.min(width,src.width),th=Math.min(height,src.height);
  const pr=renderer.getPixelRatio();
  const viewport=renderer.getViewport(new Vector4());
  const auto=renderer.shadowMap.autoUpdate;
  try{
    renderer.shadowMap.autoUpdate=false;
    renderer.setViewport(0,0,tw/pr,th/pr);
    for(let y=0;y<height;y+=th)for(let x=0;x<width;x+=tw){
      view.setViewOffset(width,height,x,y,tw,th);
      renderer.render(scene,view);
      if(renderer.getContext().isContextLost())throw Error('Graphics context lost');
      ctx.drawImage(src,0,src.height-th,tw,th,x,y,tw,th);
    }
  }finally{
    renderer.setViewport(viewport);
    renderer.shadowMap.autoUpdate=auto;
    renderer.render(scene,camera);
  }
  return out;
}
