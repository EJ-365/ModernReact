// Hourly precipitation is the preceding hour's total. Never include completed
// hours, extrapolate a short series, or treat missing data as zero.
export function rainOutlook(hourly,index,minute=0){
  const a=hourly?.precipitation;
  if(!Array.isArray(a)||!Number.isInteger(index)||index<0)return null;
  const fraction=Math.min(1,Math.max(0,minute));
  const totals=[];
  for(const hours of [1,6,24]){
    let sum=0;
    for(let j=1;j<=hours+(fraction>0?1:0);j++){
      const v=a[index+j];
      if(!Number.isFinite(v)||v<0){sum=null;break}
      sum+=v*(j===1?1-fraction:j>hours?fraction:1);
    }
    totals.push(sum);
  }
  return totals;
}
export function activeBulletin(p,time=Date.now()){
  const expires=Date.parse(p?.expires),ends=Date.parse(p?.ends),starts=Date.parse(p?.effective);
  return p?.status==='Actual'&&p.messageType!=='Cancel'&&expires>time&&
    (!Number.isFinite(ends)||ends>time)&&(!Number.isFinite(starts)||starts<=time);
}
export function alertSummary(feed,now=Date.now()){
  if(!feed?.ok||!feed.at||now-feed.at>300000||feed.at>now||!Array.isArray(feed.features))return null;
  return feed.features.filter(f=>activeBulletin(f.properties,now)&&/flood|hurricane|tropical storm|storm surge|red flag|fire weather|wildfire/i.test(f.properties.event));
}
export function drift(wind,bearing){
  if(!Number.isFinite(wind)||!Number.isFinite(bearing)||wind<=0)return [0,0];
  const a=bearing*Math.PI/180;
  return [-Math.sin(a)*wind*.44704,Math.cos(a)*wind*.44704];
}
export function exposure(zones,x,z){
  let peak=0;
  for(const a of zones){
    const dx=x-a.x,dz=z-a.z;
    if(Math.abs(dx)>=a.r||Math.abs(dz)>=a.r)continue;
    const k=1-(dx*dx+dz*dz)/(a.r*a.r);
    if(k>peak)peak=k;
  }
  return peak;
}
// Spatial index for proximity to scenario channels. No elevation or depth claim.
export function channelIndex(rows,width){
  const grid=new Map(),cell=500;
  for(const [,p] of rows)for(let i=1;i<p.length;i++){
    const [x,z]=p[i-1],[a,b]=p[i],dx=a-x,dz=b-z,L=dx*dx+dz*dz;
    if(!L)continue;
    const edge={x,z,dx,dz,L};
    for(let u=Math.floor((Math.min(x,a)-width)/cell);u<=Math.floor((Math.max(x,a)+width)/cell);u++)
    for(let v=Math.floor((Math.min(z,b)-width)/cell);v<=Math.floor((Math.max(z,b)+width)/cell);v++){
      const id=u*100000+v;if(!grid.has(id))grid.set(id,[]);grid.get(id).push(edge);
    }
  }
  return (x,z)=>{
    const list=grid.get(Math.floor(x/cell)*100000+Math.floor(z/cell));
    if(!list)return 0;
    let min=width*width;
    for(const a of list){
      const u=x-a.x,v=z-a.z,t=Math.max(0,Math.min(1,(u*a.dx+v*a.dz)/a.L));
      min=Math.min(min,(u-t*a.dx)**2+(v-t*a.dz)**2);
    }
    return 1-Math.sqrt(min)/width;
  };
}
