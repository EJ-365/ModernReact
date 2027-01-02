import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export const people=[
 ['Maya',true,'#995738','#291e1a','curls','#317c73',.97],
 ['Eli',false,'#75432d','#241d1b','fade','#375b83',1.045],
 ['Sofia',true,'#c68a65','#47281f','waves','#9f4452',.94],
 ['Theo',false,'#d79e78','#58372c','sweep','#986034',1],
 ['June',true,'#e1aa86','#201e22','bun','#726299',.96],
 ['Andre',false,'#945a3e','#221916','curls','#30695b',1.02],
 ['Leah',true,'#f1bd99','#a26639','pony','#376381',1.01],
 ['Nico',false,'#b97850','#352620','fade','#663c4b',.985]
, ['Ejay',false,'#895237','#1b1716','fade','#1b6985',1.025]
];
export function pedestrian(index,style,outfit={}){
 const [,female,skin,hair,cut,jacket,height]=people[index];
 const root=new T.Group(),materials=new Map(),parts=new Map();
 root.scale.setScalar(height);
 function group(parent,x=0,y=0,z=0){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
 function mat(color,key=color){
   if(!materials.has(key)){
     const m=new T.MeshStandardMaterial({color,roughness:.82,vertexColors:true});
     // Local soft portrait fill, no extra scene lights or shadow passes.
     m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
       '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb * (0.42 + 0.58 * max(0.0,dot(normal,normalize(vec3(-0.4,0.65,0.8)))));')};
     materials.set(key,m);
   }
   return materials.get(key);
 }
 const face=mat(skin),fabric=mat(jacket),locks=mat(hair),trim=mat('#ffffff');
 const pack=mat('#33556d');const navy=mat(outfit.pantsColor||'#253448','pants'),shoes=mat(outfit.shoeColor||'#d5d9df','shoes'),cups=mat(outfit.audioColor||'#407f86','earcups');
 const {shoeStyle='runner',pantsStyle='jeans',audioStyle='studio'}=outfit;
 const dark='#171820',ivory='#ede8da';
 function add(parent,m,g,color=0xffffff){
   g.deleteAttribute("uv");
   if(!m.isMaterial){color=m;m=trim}
   const c=new T.Color(color),v=g.attributes.position;
   const rgb=new Float32Array(v.count*3);
   for(let i=0;i<v.count;i++)c.toArray(rgb,i*3);
   g.setAttribute('color',new T.BufferAttribute(rgb,3));
   if(!parts.has(parent))parts.set(parent,new Map());
   const bucket=parts.get(parent);
   if(!bucket.has(m))bucket.set(m,[]);
   bucket.get(m).push(g.index?g.toNonIndexed():g);
 }
 function oval(parent,m,x,y,z,w,h,d,rot=0,color,box=false){
   const g=box?new RoundedBoxGeometry(1,1,1,2,.18):new T.SphereGeometry(.5,14,10);
   add(parent,m,g.scale(w,h,d).rotateZ(rot).translate(x,y,z),color);
 }
 function line(parent,m,r,points,tint){
   const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
   add(parent,m,new T.TubeGeometry(curve,10,r,6,false),tint);
 }
 // Elliptical sections from bottom to top. Different widths shape jaw, waist and joints.
 function form(parent,m,rows){
   const vertices=[],indices=[],n=32;
   rows.forEach(([y,x,z,b=0],j)=>{
     for(let i=0;i<n;i++){
       const a=i*Math.PI*2/n;
       vertices.push(Math.sin(a)*x,y,b+Math.cos(a)*z);
       const k=j*n+i,l=j*n+(i+1)%n;
       if(j)indices.push(k-n,l-n,k,l-n,l,k);
     }
   });
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();add(parent,m,g);
 }
 const hips=group(root,0,.921),body=group(hips),head=group(body,0,.674),eyes=group(head,0,.012),hat=group(head),bag=group(body),phones=group(head);
 const jaw=female?.066:.079;
 form(head,face,[[-.116,.006,.009,.057],[-.109,.036,.044,.038],[-.088,jaw*.85,.077,.011],[-.057,jaw,.092,.002],[-.018,.087,.099],[.008,.09,.095],[.04,.089,.101],[.08,.084,.094],[.111,.061,.066],[.128,.001,.002]]);
 form(head,face,[[-.038,.006,.006,.101],[-.03,.017,.014,.104],[-.021,.014,.018,.105],[.01,.009,.011,.094],[.031,.006,.005,.092]]);
 oval(head,face,0,-.121,0,.101,.154,.111);
 const mouth=female?'#974942':'#84443a';
 for(const s of [-1,1]){
   oval(head,face,s*.088,-.009,-.003,.027,.057,.033);
   oval(head,face,s*.097,-.009,.004,.011,.035,.012,0,0xbf9489);
   oval(head,face,s*.012,-.03,.104,.018,.013,.017);
   oval(head,'#4c2a25',s*.01,-.034,.112,.006,.003,.004);
   oval(eyes,'#e4dace',s*.034,0,.087,.033,.012,.012,s*.07);
   oval(eyes,index===6?'#4a5949':'#503a2b',s*.033,0,.092,.012,.012,.004);
   oval(eyes,'#19151b',s*.033,0,.094,.006,.007,.002);
   oval(eyes,ivory,s*.033-.002,.002,.095,.0025,.0025,.001);
   line(eyes,dark,.0014,[[s*.018,0,.093],[s*.034,.006,.092],[s*.051,.002,.081]]);
   line(head,locks,female?.0026:.0037,[[s*.016,.03,.098],[s*.038,.036,.09],[s*.057,.029,.078]]);
   line(head,mouth,.003,[[0,-.055,.096],[s*.009,-.054,.096],[s*.026,-.054,.089]]);
   line(head,mouth,.0038,[[0,-.062,.096],[s*.012,-.061,.094],[s*.026,-.054,.089]]);
   line(head,'#502926',.001,[[0,-.058,.1],[s*.014,-.058,.097],[s*.027,-.053,.089]]);
   if(audioStyle==='buds'){
     oval(phones,cups,s*.122,-.014,.014,.043,.038,.041);
     line(phones,cups,.009,[[s*.132,-.014,.014],[s*.133,-.035,.018],[s*.126,-.056,.025]]);
     oval(phones,dark,s*.142,-.014,.014,.004,.014,.012);
   }else{
     const h=audioStyle==='studio'?.112:.083,w=h*.86;
     oval(phones,dark,s*.112,-.009,0,.059,h,w);
     oval(phones,cups,s*.137,-.009,0,.038,h*.96,w*.97);
     oval(phones,'#a1acb3',s*.151,-.009,0,.012,h*.79,w*.78);
     oval(phones,cups,s*.157,-.009,0,.012,h*.71,w*.71);
     for(let j=-1;j<=1;j++)oval(phones,ivory,s*.163,-.009,.009*j,.003,j?.014:.026,.003);
     line(phones,cups,.01,[[s*.122,.071,0],[s*.144,.042,0],[s*.15,.021,0]]);
   }
   if(female)oval(head,'#ebbd76',s*.095,-.038,.007,.009,.015,.009);
 }
 if(audioStyle!=='buds'){
   const top=outfit.helmet?.212:.175;
   for(const z of [-.011,.011])line(phones,dark,.013,[[-.135,.04,z],[-.119,top*.7,z],[0,top,z],[.119,top*.7,z],[.135,.04,z]]);
   line(phones,cups,.009,[[-.113,top*.77,0],[0,top+.009,0],[.113,top*.77,0]]);
 }
 const hairGroup=group(head);
 const pony=(style||cut)==='pony',styleName=pony?'bun':style||cut;
 if(pony)for(let i=0;i<19;i++){
   const a=i*2.4,x=.039*Math.cos(a),z=.034*Math.sin(a);
   line(hairGroup,locks,.012,[[0,.109,-.113],[x,.123,-.155+z],[x*1.17,.025,-.19+z],[x*.92,-.104,-.174+z],[x*.67+.02,-.215+.03*Math.cos(i),-.194+z]],i%3?0xffffff:0xd9c2ab);
 }
 oval(hairGroup,locks,0,.058,-.028,.197,.18,.186);
 oval(hairGroup,locks,0,.09,.016,.183,.114,.19);
 // Overlapping curved locks break up the hairline and part around the temples.
 if(styleName==='waves'||styleName==='bun'||styleName==='sweep'){
   for(const s of [-1,1])for(let j=0;j<16;j++){
     const u=j/16,part=styleName==='sweep'?-.045:-.014;
     line(hairGroup,locks,.0036,[[part,.105+u*.035,.098-u*.072],
       [s*.049,.083+u*.052,.101-u*.063],[s*.085,.058+u*.059,.062-u*.066],
       [s*.093,.019+u*.042,.035-u*.081]],j%3?0xfaf5ef:0xbca390);
   }
 }
 if(!pony&&styleName==='bun')oval(hairGroup,locks,0,.114,-.105,.142,.136,.139);
 for(let i=0;i<42;i++){
   const a=i*2.39996,s=Math.sin(a),c=Math.cos(a),u=i/41;
   const tint=i%3?0xffffff:0xab9992;
   if(styleName==='curls'||styleName==='fade'){
     const r=Math.sqrt(1-u*u),size=(styleName==='fade'?.032:.066)*(.82+.18*Math.sin(i*7));
     oval(hairGroup,locks,.096*r*s,.076+.075*u-.048*Math.max(0,-c)*r,.099*r*c-.01,size,size*1.18,size,a,tint);
   }else if(styleName==='waves'){
     const side=i%2?1:-1,f=Math.floor(i/2)/20,arc=f*1.65;
     const x=side*.107*Math.cos(arc),z=.023-.142*Math.sin(arc),sway=.014*Math.cos(f*10);
     line(hairGroup,locks,.015,[[side*.022,.129,.04-f*.11],[x*.81,.089,z*.93],[x,.026,z],[x*1.12,-.04,z-.013],[x*.97,-.114,z-.036+sway],[x*1.18,-.174,z-.019],[x*1.15+sway,-.235+.027*Math.sin(f*13),z-.045]],i%4?0xffffff:0xc5a18d);
   }else if(styleName==='bun'){
     const side=i%2?1:-1,f=i/42;
     const trail=styleName==='waves';
     line(hairGroup,locks,.011,[[side*.012,.134,.035],[side*.07,.109,.063-f*.123],[side*.09,.046,.053-f*.126],[side*(trail?.096:.061),trail?-.062:.048,trail?.028-f*.128:-.09],[side*(trail?.099+.021*Math.cos(i):.018),trail?-.238+.024*Math.sin(i):.109,trail?.045-f*.17:-.147]],tint);
   }else{
     line(hairGroup,locks,.009,[[-.069,.073,.06-u*.09],[-.032,.115+.03*u,.084-.112*u],[.045,.105+.041*u,.09-.119*u],[.089,.049+.047*u,.034-.107*u]],tint);
   }
 }
 oval(hat,fabric,0,.102,-.006,.228,.144,.246);
 oval(hat,fabric,0,.062,.107,.203,.014,.164);
 const shoulder=female?.173:.2;
 form(body,fabric,[[-.053,.153,.113],[0,.163,.118],[.11,female?.135:.163,.107],[.26,shoulder,.129],[.39,shoulder,.119],[.461,.154,.092],[.505,.076,.074],[.51,.052,.055]]);
 line(body,'#b6b9bb',.003,[[0,0,.119],[0,.11,.11],[0,.27,.131],[0,.39,.121],[0,.501,.075]]);
 oval(hips,navy,0,-.016,0,.335,.207,.235);
 oval(bag,pack,0,.246,-.169,.324,.422,.182,0,undefined,true);
 for(const s of [-1,1]){
   oval(bag,pack,.159*s,.161,-.171,.06,.168,.117,0,0xc4c7d3,true);
   line(bag,dark,.006,[[s*.143,.14,-.21],[s*.147,.35,-.203],[s*.105,.435,-.185],[0,.447,-.181]]);
 }
 oval(bag,dark,0,.181,-.254,.257,.178,.062,0,undefined,true);
 oval(bag,ivory,0,.22,-.286,.13,.012,.005);
 const legs=[];
 for(const s of [-1,1]){
   oval(body,fabric,s*(shoulder-.022),.377,0,.169,.16,.175);
   line(body,fabric,.022,[[s*.009,.493,.072],[s*.076,.494,.027],[s*.061,.494,-.052],[0,.492,-.07]],0xb8babc);
   line(body,fabric,.006,[[s*.163,.139,.046],[s*.112,.096,.086],[s*.08,.074,.103]],0xc4c6c9);
   line(bag,pack,.021,[[s*.125,.33,-.179],[s*.12,.476,0],[s*.134,.362,.099],[s*.143,.148,.06],[s*.134,.102,-.146]]);
   const arm=group(body,s*(shoulder-.009),.388),elbow=group(arm,0,-.297),hip=group(hips,s*.087),knee=group(hip,0,-.431),foot=group(knee,0,-.412);
   form(arm,fabric,[[-.324,.045,.047],[-.195,.057,.06],[-.02,.069,.082],[.04,.052,.06],[.066,.004,.008]]);
   form(elbow,fabric,[[-.255,.04,.042],[-.218,.043,.046],[-.087,.052,.06],[.028,.047,.05]]);
   oval(elbow,face,0,-.309,0,.064,.153,.082);
   oval(elbow,face,-s*.019,-.299,.036,.032,.069,.036);
   const cargo=pantsStyle==='cargo',jog=pantsStyle==='joggers',wide=pantsStyle==='relaxed';
   const cuff=wide?.079:jog?.046:cargo?.07:.058;
   form(hip,navy,[[-.464,.062,.065],[-.405,wide?.084:.071,.08],[-.24,cargo||wide?.089:.078,.094],[-.106,.087,.108],[.027,.088,.107]]);
   form(knee,navy,[[-.395,cuff,cuff+.008],[-.33,cuff+.004,cuff+.012],[-.139,wide?.079:.071,.082],[.034,.062,.069]]);
   if(cargo){
     oval(hip,navy,s*.088,-.24,0,.044,.155,.134,0,0xc3c7cb,true);
     oval(hip,navy,s*.099,-.195,0,.034,.047,.146,0,0xe0e2ed,true);
     oval(hip,dark,s*.115,-.202,0,.005,.013,.013);
   }else if(jog){
     line(hip,ivory,.006,[[s*.088,-.062,0],[s*.078,-.24,0],[s*.07,-.401,0]]);
     line(knee,ivory,.006,[[s*.068,0,0],[s*.072,-.14,0],[s*.053,-.333,0]]);
     oval(knee,navy,0,-.368,0,.113,.064,.124,0,0xaaaaaa,true);
   }else line(hip,navy,.003,[[s*.089,-.06,0],[s*.081,-.22,0],[s*(wide?.085:.072),-.408,0]],0x979aa8);
   const boot=shoeStyle==='boot',high=shoeStyle==='high',slip=shoeStyle==='slip';
   const sole=boot?dark:ivory;
   // Flat contact patch, rolled toe, heel counter and pull tab.
   form(foot,dark,[[-.075,0,0,.036],[-.075,.058,.113,.036],[-.07,.065,.132,.047],[-.057,.066,.136,.05],[-.054,0,0,.05]]);
   oval(foot,shoes,0,.006,-.065,.093,.069,.031,0,0x9299a2,true);
   oval(foot,sole,0,.024,-.081,.027,.015,.008,0,undefined,true);
   if(!slip){
     oval(foot,shoes,0,.01,.052,.077,.036,.103,0,0x999999);
     for(const side of [-1,1])line(foot,sole,.003,[[side*.037,.021,.022],[-side*.037,.024,.05],[side*.035,.017,.08]]);
   }
   oval(foot,sole,0,-.047,.049,.132,.036,.269,0,undefined,boot||high);
   oval(foot,shoes,0,-.023,.047,.124,.079,.245);
   oval(foot,shoes,0,.004,-.019,.122,.103,.122);
   oval(foot,high?ivory:shoes,0,-.022,.13,.112,.051,.09);
   if(high||boot){
     oval(foot,shoes,0,.036,-.009,.144,.125,.159,0,undefined,true);
     oval(foot,boot?dark:ivory,0,.084,-.012,.15,.034,.165,0,undefined,true);
     for(let j=0;j<3;j++)oval(foot,sole,0,.032+j*.017,.067,.086,.007,.01);
   }
   if(boot){
     for(let j=0;j<6;j++)oval(foot,dark,0,-.067,-.052+j*.04,.125,.017,.023,0,undefined,true);
   }else if(slip){
     oval(foot,shoes,0,.005,.064,.122,.048,.075,0,0xbfc5d1);
     oval(foot,ivory,s*.058,.006,.038,.008,.018,.026);
   }else line(foot,ivory,.008,[[s*.052,-.009,-.042],[s*.062,-.022,.012],[s*.054,-.009,.107]]);
   if(!slip)for(let j=0;j<4;j++)line(foot,boot?'#ccb38a':ivory,.004,[[-.036,.014-j*.003,.026+j*.018],[0,.025-j*.003,.031+j*.018],[.036,.014-j*.003,.026+j*.018]]);
   legs.push({s,arm,elbow,hip,knee,foot});
 }
 for(const [parent,groups] of parts)for(const [m,geos] of groups){
   const mesh=new T.Mesh(mergeGeometries(geos),m);parent.add(mesh);
 }
 const shade=new T.Mesh(new T.CircleGeometry(.32,22),new T.MeshBasicMaterial({color:0x121720,transparent:true,opacity:.29,depthWrite:false}));
 shade.rotation.x=-Math.PI/2;shade.position.y=.009;root.add(shade);
 return {root,hips,body,head,limbs:legs,hairGroup,hat,bag,phones,pack,pantsColor:navy,shoeColor:shoes,audioColor:cups,skin:face,fabric,hair:locks,height,animate(t,v,clock,night){
   for(const m of materials.values())m.emissive.copy(m.color).multiplyScalar(.045+.5*night);
   eyes.scale.y=1-.95*Math.pow(Math.max(0,Math.cos(clock*1.63)),290);
   head.rotation.y=.11*Math.sin(clock*.82)+.052*Math.sin(clock*1.91);
   head.rotation.x=.023*Math.sin(clock*2.2);
   // Half a stride is stance. Solve the thigh and shin from the ankle
   // position so that the planted shoe travels backwards at walking speed.
   body.rotation.y=.041*Math.cos(t)*v;
   body.scale.y=1+.004*Math.sin(clock*2.9);
   hips.position.y=.913-v*(.036+.011*Math.cos(2*t));
   hips.position.x=(female?.009:.006)*Math.sin(t)*v;
   for(const {s,arm,elbow,hip,knee,foot} of legs){
     const phase=(t/(2*Math.PI)+(s<0?.5:0))%1;
     const stance=phase<.5,u=stance?2*phase:2*phase-1;
     const lift=stance?0:Math.sin(Math.PI*u)**2;
     const reach=stance?.31-.62*u:.31*(2*u*u*(3-2*u)-1);
     const z=reach*v;
     const pitch=v*(stance?.19*u**6-.22*(1-u)**6:.19*(1-u)-.22*u+.12*Math.sin(2*Math.PI*u));
     const sole=.076*Math.cos(pitch)+Math.max(.185*Math.sin(pitch),-.081*Math.sin(pitch));
     const y=hips.position.y-sole-.043*lift*v;
     const a=.431,b=.412;
     const bend=Math.acos(T.MathUtils.clamp((y*y+z*z-a*a-b*b)/(2*a*b),-1,1));
     hip.rotation.x=-Math.atan2(z,y)-Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend));
     knee.rotation.x=bend;
     foot.rotation.x=pitch-hip.rotation.x-bend;
     const swing=s*Math.cos(t)*v;
     arm.rotation.x=.32*swing;arm.rotation.z=s*.081;
     elbow.rotation.x=-.21-.1*v+.09*swing;
   }
 }};
}
