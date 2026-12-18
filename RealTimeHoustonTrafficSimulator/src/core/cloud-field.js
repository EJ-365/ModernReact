// Bake coherent density once. Pixel rows run from the base to the crown.
const smooth=t=>t*t*(3-2*t);
const sat=t=>Math.max(0,Math.min(1,t));
export function cloudField(seed,size=128){
  const grid=new Float32Array(64*64), rgba=new Uint8Array(size*size*4);
  for(let i=0;i<grid.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    grid[i]=seed/2147483648-1;
  }
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    const a=(j&63)*64,b=((j+1)&63)*64,l=i&63,r=(i+1)&63;
    return (grid[a+l]*(1-u)+grid[a+r]*u)*(1-v)+(grid[b+l]*(1-u)+grid[b+r]*u)*v;
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=(i+.5)/size*2-1,y=(j+.5)/size*2-1;
    let n=0;
    for(let f=2,a=.31;f<=32;f*=2,a*=.52)n+=a*noise(x*f+11,y*f+7);
    const edge=smooth(sat((1-Math.max(Math.abs(x),Math.abs(y)))*6));
    const d=.78-x*x-y*y*(y<0?1.48:1.06)+n*(.72+.28*Math.min(1,2*(x*x+y*y)));
    const alpha=edge*smooth(sat((d+.14)*1.87));
    const light=sat(.79+y*.29+n*.23+.09*noise(x*6,y*6));
    const k=(j*size+i)*4;
    rgba[k]=light*255;rgba[k+1]=sat(light+.018)*255;rgba[k+2]=sat(light+.055)*255;
    rgba[k+3]=Math.round(alpha*255);
  }
  return rgba;
}
// Meteorological bearing is the direction wind comes from. North is -Z.
export function cloudWind(deg,mph){
  const a=deg*Math.PI/180,v=Math.max(0,Math.min(150,mph))*.44704;
  return [-Math.sin(a)*v,Math.cos(a)*v];
}
