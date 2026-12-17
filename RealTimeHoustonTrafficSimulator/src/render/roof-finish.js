import * as T from 'three';
// Meter-scale membrane rolls and expansion joints. Mipmaps average seams at altitude.
export function roofFinish(scale=24){
  const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d');
  for(let j=0;j<4;j++)for(let i=0;i<12;i++){
    const x=Math.floor(i*256/12),y=j*64;
    const value=235+(i*5+j*7)%17;
    ctx.fillStyle='rgb('+value+','+value+','+value+')';
    ctx.fillRect(x,y,23,64);
    ctx.fillStyle='#adadae';ctx.fillRect(x,y,1,64);
    ctx.fillStyle='#c6c6c6';ctx.fillRect(x,y,23,1);
  }
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(1/scale,1/scale);tex.anisotropy=4;
  return tex;
}
