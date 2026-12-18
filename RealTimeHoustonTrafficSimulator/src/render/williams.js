import {Vector2} from 'three';
// Half widths in metres. Centre flutes continue past the outer setbacks.
const widths=new Map([[38,22.6],[197,21.5],[226,19.5],[233,17.8],[250,15.6],[261,13.2],[274,11.7]]);
export function williamsPlan(center,height,scale){
 const radius=widths.get(height),ring=[],fluted=height>38&&height<=250;
 const side=[[-radius+2.1,-radius+2.1],[-radius+2.1,-radius]];
 if(fluted){
   const face=height<=233?21.5:18.2;
   side.push([-10.7,-radius],[-10.7,-face]);
   for(const x of [-8,-4,0,4,8]){
     side.push([x-.92,-face],[x-.92,-face+1.1],[x+.92,-face+1.1],[x+.92,-face]);
   }
   side.push([10.7,-face],[10.7,-radius]);
 }
 side.push([radius-2.1,-radius]);
 for(let j=0;j<4;j++){
   const a=j*Math.PI/2-.026,c=Math.cos(a),s=Math.sin(a);
   for(const [x,z] of side){
     const v=new Vector2(center.x+(x*c-z*s)*scale,center.z+(x*s+z*c)*scale);
     if(!ring.length||ring.at(-1).distanceToSquared(v)>1e-8)ring.push(v);
   }
 }
 return ring;
}
