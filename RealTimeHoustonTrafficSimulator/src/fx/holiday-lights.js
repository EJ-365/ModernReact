// Drone-light formations (New Year countdown); the sky Christmas tree was removed at the user's request.
// Flight of light coordinates in local show space. Shared by the preview and 3D scene.
export function formation(theme,caption){
 const pts=[],tau=Math.PI*2;
 function light(x,y,z,c){pts.push([x,y,z,c])}
 if(theme==='christmas')return pts; /* sky tree removed: Christmas is bulb strands + fireworks */
 /* New Year: a drone-light clock face. Seven-segment numerals drawn as clean lines of light, a gold ring that
    burns down one tenth per second, then the year with a double ring, a starburst and HAPPY NEW YEAR beneath. */
 const text=String(caption),count=text.length<=2,left=count?+text:0;
 const GOLD=0xffd27a,WHITE=0xfff4d6,BLUE=0x6ec4ff,DIM=0x2c4f78;
 const line=(x0,y0,x1,y1,c,n)=>{for(let k=0;k<=n;k++)light(x0+(x1-x0)*k/n,y0+(y1-y0)*k/n,0,c)};
 /* ring: lit arc = time left during the countdown, full double ring on the year */
 for(let i=0;i<240;i++){
  const f=i/240,a=tau*(.25-f),lit=!count||f<left/10;
  if(lit||i%3===0)light(.98*Math.cos(a),.5*Math.sin(a),0,lit?(i%6?GOLD:WHITE):DIM);
 }
 if(!count){
  for(let i=0;i<150;i++){const a=i*tau/150;light(1.07*Math.cos(a),.56*Math.sin(a),0,i%2?BLUE:WHITE)}
  for(let r=0;r<16;r++){const a=r*tau/16+.2,c=r%2?GOLD:BLUE;line(1.12*Math.cos(a),.6*Math.sin(a),1.3*Math.cos(a),.72*Math.sin(a),c,5)}
 }
 /* seven-segment numerals: a b c d e f g */
 const seg=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgedc','abc','abcdefg','abcdfg'];
 const W=count?.2:.15,H=count?.4:.27,gap=count?.36:.27,y0=count?0:.05,n=count?13:9,col=count?(left<=3?WHITE:GOLD):GOLD;
 for(let j=0;j<text.length;j++){
  const cx=(j-(text.length-1)/2)*gap,L=cx-W/2,R=cx+W/2,T=y0+H/2,B=y0-H/2,M=y0,e=W*.12;
  for(const k of seg[+text[j]]||''){
   if(k==='a')line(L+e,T,R-e,T,col,n);else if(k==='g')line(L+e,M,R-e,M,col,n);else if(k==='d')line(L+e,B,R-e,B,col,n);
   else if(k==='f')line(L,M+e,L,T-e,col,n);else if(k==='b')line(R,M+e,R,T-e,col,n);
   else if(k==='e')line(L,B+e,L,M-e,col,n);else if(k==='c')line(R,B+e,R,M-e,col,n);
  }
 }
 if(!count){
  const font={H:'57555',A:'25755',P:'65644',Y:'55222',N:'57755',E:'74647',W:'55572',R:'65655',' ':'00000'},msg='HAPPY NEW YEAR';
  for(let j=0;j<msg.length;j++)for(let row=0;row<5;row++)for(let c=0;c<3;c++){
   if(Number(font[msg[j]][row])&(4>>c))light((j-(msg.length-1)/2)*.092+(c-1)*.024,-.2-row*.03,0,WHITE);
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
