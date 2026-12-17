import * as T from 'three';
// Folded fronds share one geometry across the entire neighborhood.
export function palmCrown(){
  const points=[];
  for(let i=0;i<17;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a),lift=i/16;
    function leaf(t,side){
      const radius=t*(3.65-lift*1.9),edge=side*.42*Math.sin(t*Math.PI);
      return [radius*c-edge*s, t*(2+lift*3)-3.7*t*t-Math.abs(edge)*.65,radius*s+edge*c];
    }
    for(let n=0;n<5;n++)for(const sign of [-1,1]){
      const t=n/5,u=(n+1)/5;
      points.push(...leaf(t,0),...leaf(t,sign),...leaf(u,sign),...leaf(t,0),...leaf(u,sign),...leaf(u,0));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.computeVertexNormals();
  return g;
}
