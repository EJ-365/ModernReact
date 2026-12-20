import * as T from 'three';
// Off-axis clusters follow a spiral around a high, open trunk.
// Use the same silhouette and branch overlap at both draw distances.
export function pineClusters(far=false){
 const parts=[];
 const count=far?3:7;
 for(let i=0;i<count;i++){
   const a=i*2.4+.45,t=i/(count-1),reach=(1-t)*(far ? .32:.54);
   const g=far?new T.OctahedronGeometry(1):new T.IcosahedronGeometry(1);
   const pos=g.attributes.position;
   for(let j=0;j<pos.count;j++){
     const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
     const noise=1+.14*Math.sin(8*x+5*y-7*z+i);
     pos.setXYZ(j,x*noise,y-.16*Math.abs(x)+.09*Math.sin(z*7+i),z*noise);
   }
   const width=(far ? .94:.78)-.12*t;
   g.scale(width,far ? .75:.53+.14*t,width*.91);
   g.rotateY(a);
   g.translate(Math.cos(a)*reach,2.18+1.22*t,Math.sin(a)*reach);
   g.computeVertexNormals();
   parts.push(g);
 }
 return parts;
}
