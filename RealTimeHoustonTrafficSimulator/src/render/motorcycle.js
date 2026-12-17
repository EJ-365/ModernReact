import * as T from 'three';
export function motorcycle(){
 const group=new T.Group(),mat=c=>new T.MeshLambertMaterial({color:c});
 const tire=mat(0x15171a),metal=mat(0x747d84),paint=mat(0xffffff),jacket=mat(0x263341),head=mat(0xffffee),tail=mat(0xe13124);
 Object.assign(group.userData,{paint,lampHead:head,lampTail:tail});
 function part(g,m,x,y,z,rx=0,rz=0){
  const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.set(rx,0,rz);group.add(o);return o
 }
 function rod(a,b,r,m){
  const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A);
  const mesh=part(new T.CylinderGeometry(r,r,v.length(),6),m,...A.lerp(B,.5).toArray());
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
 }
 const oval=(x,y,z,w,h,l,m)=>part(new T.SphereGeometry(1,10,7),m,x,y,z).scale.set(w,h,l);
 for(const z of [-.74,.74]){
  part(new T.TorusGeometry(.265,.084,6,16),tire,0,.35,z,0,0).rotation.y=Math.PI/2;
  part(new T.CylinderGeometry(.19,.19,.12,12),metal,0,.35,z,0,Math.PI/2);
 }
 oval(0,.54,0,.245,.254,.4,metal);oval(0,.83,.21,.235,.186,.39,paint);
 oval(0,.79,-.35,.22,.095,.46,tire);
 for(const s of [-1,1]){
  rod([s*.115,.35,.74],[s*.115,1.02,.48],.035,metal);
  rod([s*.13,.35,-.74],[s*.13,.57,.06],.05,tire);
  rod([s*.19,.85,-.2],[s*.255,.71,.16],.1,jacket);
  rod([s*.255,.71,.16],[s*.233,.37,-.1],.085,tire);
  rod([s*.16,1.29,0],[s*.31,1.04,.44],.069,jacket);
 }
 rod([-.37,1.04,.44],[.37,1.04,.44],.032,metal);
 rod([.235,.38,.08],[.235,.53,-.8],.071,metal);
 oval(0,1.126,-.075,.246,.35,.186,jacket);
 oval(0,1.55,.07,.176,.203,.19,paint);oval(0,1.57,.18,.177,.089,.115,tire);
 oval(0,.91,.624,.113,.113,.066,head);oval(0,.79,-.79,.11,.055,.045,tail);
 return group;
}
