// Metres. Thin high cloud is patchy, even at the same indicated altitude.
export function cloudImmersion(dx,dy,dz,width,type){
  const flat=type==='ci'||type==='st';
  const height=width*(flat ? .095 : .34);
  const d2=(dx*dx+dz*dz)/(.18*width*width)+((dy-(flat ? .045 : .19)*width)/height)**2;
  if(d2>=1)return 0;
  const t=1-d2;
  return t*t*(3-2*t);
}
