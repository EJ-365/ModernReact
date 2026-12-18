const clean=s=>String(s||'').trim().replace(/\s+/g,' ');
export function roadTitle(p){
 if(!p)return '';
 if(p.departure)return 'Pulling out';
 const n=clean(p.name),r=clean(p.ref);
 if(/_link$/.test(p.h||''))return /\b(ramp|exit)\b/i.test(n)?n:'Ramp'+(n||r?' · '+(n||r):'');
 if(/\b(frontage|feeder|access|service|tollway|toll road)\b/i.test(n))return n;
 if(!n)return r||'Unnamed road';
 if(!r||n.toLowerCase().includes(r.toLowerCase()))return n;
 return r.length+n.length<29?r+' · '+n:n;
}
// Use the active path index (not the nearest highway). Draw only the next
// few hundred metres in the car's heading frame, with the car at (50,68).
export function navigation(path,index,s,position,heading,speed){
 if(!path?.length)return null;
 let i=Math.max(0,Math.min(index||0,path.length-1));
 while(i+1<path.length&&path[i+1].s<=s)i++;
 while(i>0&&path[i].s>s)i--;
 const p=path[i],title=roadTitle(p);
 const span=Math.max(105,Math.min(460,speed*12)),scale=60/span;
 const fx=Math.sin(heading),fz=Math.cos(heading);
 let line='M50 68',next='';
 for(let j=i+1;j<Math.min(path.length,i+100);j++){
  const q=path[j],dx=q.x-position.x,dz=q.z-position.z;
  const x=50+(dz*fx-dx*fz)*scale,y=68-(dx*fx+dz*fz)*scale;
  line+=' L'+x.toFixed(1)+' '+y.toFixed(1);
  if(q.s-s>span*1.4)break;
  if(!next&&!q.parking&&!q.departure&&(q.name||q.ref)){
   const label=roadTitle(q);
   if(label!==title)next='Next · '+label+' · '+Math.max(1,Math.round((q.s-s)*3.28084))+' ft';
  }
 }
 return {title,line,next,limit:p.ff};
}
