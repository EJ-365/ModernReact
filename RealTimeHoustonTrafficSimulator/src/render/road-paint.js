// Positive transverse coordinates are to the driver's right.
// Local classifications are visual estimates when striping tags are absent.
export function directionalLanes(r){
  if(r.j)return Math.max(1,+r.l||1);
  const one=!!r.o&&!['0','no','-1'].includes(r.o);
  if(!one)return -Math.max(1,Math.floor((+r.l||2)/2));
  if(+r.l>=1)return Math.floor(+r.l);
  return r.w>=6.5?Math.max(2,Math.round((r.w-1.2)/3.6)):1;
}
export function roadPaint(r){
  const width=Number(r.w)||7;
  if(r.j)return [width/2,Math.max(1,+r.l||1),5];
  const signed=directionalLanes(r),one=signed>0,count=Math.abs(signed);
  const major=/^(motorway|trunk)/.test(r.h);
  const local=r.h==='residential';
  const feeder=local&&(width>=8.2||(width>=7&&/\b(drive|boulevard|avenue|parkway|road|blvd|dr|ave|rd)$/i.test(r.n||'')));
  // 0 quiet lane, 1 neighborhood collector, 2 arterial, 3 highway, 4 ramp.
  let kind=major?(r.h.endsWith('_link')?4:3):local?(feeder||one||count>1?1:0):2;
  if(r.h==='living_street'||(!one&&width<5.4))kind=0;
  // Only explicitly tagged, dedicated single-lane HOV roadways.
  if(kind===3&&one&&count===1&&/\bHOV\b/i.test((r.n||'')+' '+(r.r||'')))kind=3.25;
  return [width/2,one?count:-count,kind];
}

export function applyRoadPaint(mat){
  const night={value:0};
  mat.userData.paintNight=night;
  mat.onBeforeCompile=s=>{
    s.uniforms.roadNight=night;
    s.vertexShader='attribute vec3 roadLayout; varying vec3 vRoadLayout;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRoadLayout=roadLayout;');
    s.fragmentShader=`
      varying vec3 vRoadLayout;
      uniform float roadNight;
      float htsPaint(float distanceM,float widthM,float px){
        float aa=max(.005,.52*px);
        return (1.-smoothstep(max(0.,widthM*.5-aa),widthM*.5+aa,abs(distanceM)))*min(1.,widthM/max(.01,px));
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float across=vMapUv.x*7., along=vMapUv.y*7.;
      float aaX=fwidth(across), aaZ=fwidth(along);
      float hw=vRoadLayout.x, lanes=abs(vRoadLayout.y), kind=vRoadLayout.z;
      bool oneDir=vRoadLayout.y>0.;
      // Suburban gutter and expansion seams fade to the base material at altitude.
      if(kind<1.5 && aaX<.55){
        float edge=hw-abs(across);
        float fade=1.-smoothstep(.14,.55,aaX);
        float gutter=1.-smoothstep(.28,.43,edge);
        float cut=abs(fract(along/4.6+.5)-.5)*4.6;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.29,.26)*diffuse,fade*gutter*.64);
        diffuseColor.rgb*=1.-fade*(.16*htsPaint(edge-.36,.028,aaX)+.13*htsPaint(cut,.035,aaZ));
      }
      // Keep the usable lane centered on wide single-lane HOV decks.
      float offsetM=max(.5,hw-.6);
      bool highway=kind>2.5 && kind<4.5;
      if(highway && oneDir && lanes<1.5)offsetM=min(offsetM,1.88);
      // Track wear follows each lane instead of repeating at a fixed texture width.
      if(kind>1.5 && aaX<.55){
        float span=max(2.,offsetM*(oneDir?2.:1.)/max(lanes,1.));
        float dist=abs(fract((across+offsetM)/span)-.5)*span;
        float wear=1.-smoothstep(.04,.39,abs(dist-.79));
        float shoulder=smoothstep(offsetM-.12,offsetM+.25,abs(across));
        diffuseColor.rgb*=1.-(1.-smoothstep(.15,.55,aaX))*(wear*.084+shoulder*.16);
      }
      float paintWhite=0.,paintYellow=0.;
      if(kind>3.2&&kind<3.3&&aaZ<1.2){
        float station=abs(mod(along,122.)-61.);
        float diamond=(abs(across)+station*.285-.77)*.962;
        paintWhite=htsPaint(diamond,.17,aaX+.285*aaZ)*(1.-smoothstep(.28,1.2,aaZ));
      }
      if(kind>.5){
        float stripe=kind>4.5?.13:(kind>2.5?.17:.14);
        
        if(kind>1.5){
          paintWhite=max(paintWhite,htsPaint(across-offsetM,stripe,aaX));
          float leftEdge=htsPaint(across+offsetM,stripe,aaX);
          if(oneDir)paintYellow=leftEdge;
          else paintWhite=max(paintWhite,leftEdge);
        }
        if(!oneDir)paintYellow=htsPaint(abs(across)-.155,kind<1.5?.115:.145,aaX);
        if(lanes>1.5){
          float spacing=offsetM*(oneDir?2.:1.)/lanes;
          float lateral=oneDir?across+offsetM:abs(across);
          float j=clamp(floor(lateral/spacing+.5),1.,lanes-1.);
          float period=kind>4.5?4.0:(kind>3.5?6.1:12.2);
          float dash=abs(fract(along/period+.375)-.5)*period;
          float blur=clamp(aaZ*.55,.015,period*.22);
          float mask=1.-smoothstep(period*.125-blur,period*.125+blur,dash);
          float laneD=lateral-j*spacing;
          paintWhite=max(paintWhite,htsPaint(laneD,stripe,aaX)*mix(mask,.25,smoothstep(.08*period,.46*period,aaZ)));
          if(kind<4.5 && max(aaX,aaZ)<.24){
            float stud=htsPaint(laneD,.13,aaX)*htsPaint(dash-period*.5,.23,aaZ);
            stud*=1.-smoothstep(.08,.24,max(aaX,aaZ));
            paintWhite=max(paintWhite,stud);
            totalEmissiveRadiance+=vec3(.28,.27,.23)*stud*roadNight;
          }
        }
        if(kind>2.5 && kind<4.5){
          // Close-up shoulder grooves, filtered out before they alias.
          float edgeD=abs(across)-offsetM;
          if(edgeD>.12 && aaZ<.18){
            float groove=abs(fract(along/.305)-.5)*.305;
            float band=htsPaint(edgeD-.34,.29,aaX);
            diffuseColor.rgb*=1.-.29*band*htsPaint(groove,.115,aaZ)*(1.-smoothstep(.045,.18,aaZ));
          }
          float joint=abs(fract(along/5.5+.5)-.5)*5.5;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.285,.26)*diffuse, .29);
          diffuseColor.rgb*=1.-.21*htsPaint(joint,.042,aaZ);
        }
      }
      float visibilityM=1.-smoothstep(.48,2.3,aaX);
      vec3 whiteInk=vec3(.85,.83,.76),yellowInk=vec3(.99,.60,.045);
      vec3 ink=mix(whiteInk,yellowInk,step(paintWhite,paintYellow));
      float lineMask=max(paintWhite,paintYellow)*visibilityM;
      diffuseColor.rgb=mix(diffuseColor.rgb,ink,lineMask*.90);
      totalEmissiveRadiance+=ink*lineMask*roadNight*.10;
    `);
  };
}
