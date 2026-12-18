// Flight of light coordinates in local show space. Shared by the preview and 3D scene.
const digits=['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717'];
export function formation(theme,caption){
 const pts=[],tau=Math.PI*2;
 function light(x,y,z,c){pts.push([x,y,z,c])}
 if(theme==='christmas'){
  for(let i=0;i<720;i++){
   const h=i/720,a=i*2.4,r=(1-h)*.37*(1-.18*((h*5)%1));
   light(Math.cos(a)*r,h-.5,Math.sin(a)*r,i%11===0?0xff5146:i%7===0?0xffedb1:0x42da98);
  }
  for(let i=0;i<320;i++){
   const h=i/320,a=h*tau*6,r=(1-h)*.385;
   light(Math.sin(a)*r,h-.5,Math.cos(a)*r,0xffc65a);
  }
  for(let i=0;i<50;i++){
   const a=Math.floor(i/5),t=i%5/5;
   const f=(n,fn)=>fn(n*tau/10)*(n%2?.039:.091);
   light(f(a,Math.sin)*(1-t)+f(a+1,Math.sin)*t,.56+f(a,Math.cos)*(1-t)+f(a+1,Math.cos)*t,0,0xffe391);
  }
 }else{
  for(let i=0;i<260;i++){
   const a=i*tau/260;
   light(.98*Math.cos(a),.46*Math.sin(a),0,i%5?0x78ccff:0xffcb6b);
  }
  const text=String(caption);
  for(let j=0;j<text.length;j++)for(let row=0;row<5;row++)for(let col=0;col<3;col++){
   if(!(Number(digits[+text[j]][row])&(4>>col)))continue;
   for(const dx of [-1,0,1])for(const dy of [-1,0,1])
    light((j-(text.length-1)/2)*.38+(col-1)*.094+dx*.025,(2-row)*.1+dy*.027,0,0xffdc89);
  }
 }
 return pts;
}
const stamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hourCycle:'h23'});
let last=-1,cached;
export function houstonNow(ms=Date.now()){
 const key=Math.floor(ms/1000);
 if(key!==last){
  const p=Object.fromEntries(stamp.formatToParts(ms).map(v=>[v.type,+v.value]));
  cached=new Date(p.year,p.month-1,p.day,p.hour,p.minute,p.second);last=key;
 }
 return cached;
}
export function newYearText(now,previewSeconds){
 const eve=now.getMonth()===11&&now.getDate()===31;
 const left=previewSeconds==null?(eve&&now.getHours()===23&&now.getMinutes()===59?60-now.getSeconds():0):10-Math.floor(previewSeconds);
 return String(left>0&&left<=10?left:now.getFullYear()+(now.getMonth()===0&&now.getDate()===1?0:1));
}
