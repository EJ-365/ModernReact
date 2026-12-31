import * as THREE from 'three';

// Convert the simulator's linear metre grid to Web Mercator. Use a quadratic
// around downtown to avoid losing precision in large global tile coordinates.
export function mapping({x,y,w,z},worldToGeo){
  const n=2**z/w;
  function project(a,b){
    const {lat,lng}=worldToGeo(a,b);
    return [(lng+180)/360*n-x/w,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*n/2-y/w];
  }
  const [u,v]=project(0,0), d=20000;
  const north=project(0,-d)[1],south=project(0,d)[1];
  return [u,v,(project(d,0)[0]-u)/d,(south-north)/(2*d),(north+south-2*v)/(2*d*d)];
}

export function photoLayer(worldToGeo,eco){
  const root='/data/houston/aerial/';
  const uniforms={photoMix:{value:0}};
  const status=document.getElementById('photoStatus');
  const toggle=document.getElementById('photoToggle');
  const layers=[];
  async function init(){
    const meta=await (await fetch(root+'index.json')).json();
    for(const tile of meta){
      if(eco && layers.length>=2)break;
      const texture=await new THREE.TextureLoader().loadAsync(root+tile.z+'.webp');
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.flipY=false;
      texture.anisotropy=eco?2:4;
      const i=layers.length;
      const [a,b,c,d,e]=mapping(tile,worldToGeo);
      uniforms['houTex'+i]={value:texture};
      uniforms['houGrid'+i]={value:new THREE.Vector4(a,b,c,d)};
      uniforms['houCurve'+i]={value:e};
      layers.push(i);
      for(const m of mats)m.needsUpdate=true;
      status.textContent='USGS • '+['Greater Houston','Metro + regional','Metro + central Houston'][i];
    }
  }
  const mats=new Set();
  init().catch(()=>{if(!layers.length)status.textContent='Terrain only • photos unavailable';});
  function patch(m){
    if(!m||mats.has(m))return;
    mats.add(m);
    const before=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey=()=>key()+'|aerial'+layers.length;
    m.onBeforeCompile=function(s,r){
      before.call(this,s,r);
      if(!layers.length)return;
      Object.assign(s.uniforms,uniforms);
      s.vertexShader='varying vec2 houXZ;\n'+s.vertexShader.replace('#include <project_vertex>',
        'houXZ=(modelMatrix*vec4(transformed,1.)).xz;\n#include <project_vertex>');
      const declarations=layers.map(i=>'uniform sampler2D houTex'+i+'; uniform vec4 houGrid'+i+'; uniform float houCurve'+i+';').join('\n');
      const blend=layers.map(i=>`{
        vec4 grid=houGrid${i};
        vec2 uvH=grid.xy+houXZ*grid.zw+vec2(0.,houCurve${i}*houXZ.y*houXZ.y);
        vec2 edge=min(uvH,1.-uvH);
        vec4 texH=texture2D(houTex${i},uvH);
        float fade=smoothstep(.001,.055,min(edge.x,edge.y))*texH.a;
        vec3 baseH=texH.rgb*1.16;
        float lumH=dot(baseH,vec3(.213,.715,.072));
        baseH=max(vec3(.009),mix(vec3(lumH),baseH,1.23));
        float leafH=smoothstep(.004,.065,baseH.g-max(baseH.r*.91,baseH.b));
        baseH*=mix(vec3(1.),vec3(.89,1.08,.92),leafH);
        float brightH=smoothstep(.17,.55,min(baseH.r,min(baseH.g,baseH.b)));
        baseH=mix(baseH,vec3(.21,.22,.19),brightH*.63);
        diffuseColor.rgb=mix(diffuseColor.rgb,baseH,fade*photoMix*mix(.18,.99,smoothstep(140.,830.,distance(cameraPosition.xz,houXZ)+abs(cameraPosition.y))));
      }`).join('\n');
      s.fragmentShader='varying vec2 houXZ; uniform float photoMix;\n'+declarations+'\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+blend);
    };
  }
  return {patch,update(night){uniforms.photoMix.value=toggle.checked?1-.72*night:0;}};
}

// Imply reflected sky and neighbouring buildings without rendering a cubemap per tower.
export function cityLight(){
  const light={value:1},rain={value:0};
  function finish(m,road=false){
    const before=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey=()=>key()+(road?'|pavement':'|glass');
    m.onBeforeCompile=function(s,r){
      before.call(this,s,r);
      Object.assign(s.uniforms,{houDay:light,houWet:rain});
      s.vertexShader='varying vec3 cityP;\n'+s.vertexShader.replace('#include <project_vertex>',
        'cityP=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      s.fragmentShader='varying vec3 cityP; uniform float houDay,houWet;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 viewH=normalize(cameraPosition-cityP);
        vec3 normalH=normalize(inverseTransformDirection(normal,viewMatrix));
        float rimH=pow(1.-clamp(dot(normalH,viewH),0.,1.),3.);
        ${road?`
          float flightH=smoothstep(180.,1700.,cameraPosition.y)*(1.-houDay);
          float districtH=.72+.14*sin(cityP.x*.003)+.14*cos(cityP.z*.004);
          outgoingLight+=flightH*districtH*vec3(.094,.053,.023)*smoothstep(.6,.96,normalH.y);
          float sheenH=houWet*(.04+.6*rimH)*smoothstep(.6,.96,normalH.y);
          outgoingLight=outgoingLight*(1.-.32*houWet)+sheenH*mix(vec3(.08,.09,.13),vec3(.48,.57,.65),houDay);
        `:`
          float hH=smoothstep(0.,195.,cityP.y);
          vec3 rayH=reflect(-viewH,normalH);
          float faceH=dot(normalH.xz,vec2(.74,-.55));
          float horizonH=smoothstep(-.45,.32,rayH.y+.31*hH);
          vec3 skyH=mix(vec3(.052,.066,.085),vec3(.27,.53,.83),horizonH);
          float weightH=(1.-abs(normalH.y))*houDay*(.065+.16*rimH+.055*hH);
          #ifdef USE_COLOR
            // Preserve each tower's tint and let solid spandrels interrupt reflections.
            float stoneH=smoothstep(-.035,.12,vColor.r-vColor.b);
            skyH*=mix(vec3(.32),vec3(1.26),clamp(vColor.rgb,0.,1.));
            weightH*=(1.-.78*stoneH)*(1.-.83*trimMask);
            outgoingLight*=mix(vec3(1.),vec3(1.58,1.19,.88),stoneH*houDay);
          #endif
          vec3 litGlass=mix(outgoingLight*(.72-.14*hH),outgoingLight*(1.43+.32*faceH),houDay);
          outgoingLight=mix(litGlass,skyH*(.91+.32*faceH),weightH);
          outgoingLight+=vec3(.026,.018,.012)*(1.-houDay)*hH*(1.-abs(normalH.y))*smoothstep(120.,850.,cameraPosition.y);
        `}
        #include <opaque_fragment>`);
    };
    m.needsUpdate=true;
  }
  return {finish,update(n,w){light.value=1-n;rain.value=w;}};
}
