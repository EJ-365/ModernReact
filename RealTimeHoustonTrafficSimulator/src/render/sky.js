import * as THREE from 'three';

// A single triangle covers the viewport at any camera altitude or far plane.
// Include the asymmetric projection offset used for tiled photographs.
export function createSky(skyUni){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const sky=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    fog:false,depthWrite:false,depthTest:false,uniforms:skyUni,
    vertexShader:`varying vec3 vD;
      void main(){
        vec2 ray=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
        vD=vec3(ray,-1.0)*mat3(viewMatrix);
        gl_Position=vec4(position.xy,0.5,1.0);
      }`,
    fragmentShader:`uniform vec3 top;uniform vec3 bot;uniform vec3 haze;
      uniform vec3 sunDir;uniform vec3 glowCol;uniform float glowI;varying vec3 vD;
      void main(){
        vec3 d=normalize(vD);
        float h=max(d.y,0.0);
        vec3 c=mix(bot,top,pow(h,0.62));
        float s=max(dot(d,sunDir),0.0);
        /* low sun: the sky on the sun's side of the horizon glows warmer and brighter (forward scattering) */
        float lowSun=1.0-smoothstep(0.05,0.45,sunDir.y);
        c=mix(c,glowCol*1.1,pow(s,2.5)*lowSun*(1.0-h)*min(.72,glowI*1.7));
        /* soft haze band, no hard line where the sky meets the ground fog */
        c+=glowCol*glowI*(pow(s,7.0)*0.5+pow(s,90.0)*0.9+pow(s,900.0)*1.6);
        gl_FragColor=vec4(mix(haze,c,smoothstep(0.0,0.2,d.y)),1.0);
        #include <colorspace_fragment>
      }`}));
  sky.frustumCulled=false;
  sky.renderOrder=-100;
  return sky;
}
