import test from 'node:test';
import assert from 'node:assert/strict';
import {streetTour} from '../src/route/street-tour.js';
function way(pts,sign=1){
 const n=pts.length/2,cum=[0],nx=[],nz=[],m=[];
 for(let i=0;i<n;i++){
  const j=i*2,k=Math.min(j+2,pts.length-2),l=Math.max(j-2,0);
  const x=pts[k]-pts[l],z=pts[k+1]-pts[l+1],d=Math.hypot(x,z);
  nx.push(-z/d);nz.push(x/d);m.push(1);
  if(j)cum.push(cum.at(-1)+Math.hypot(pts[j]-pts[l],pts[j+1]-pts[l+1]));
 }
 return {x0:-2000,x1:2000,z0:-2000,z1:2000,sign,h:'residential',hw:4,laneW:3.5,y0:.25,ff:25,f:{n,pts,cum,nx,nz,m}};
}
const C=[way([0,0,200,0]),way([200,-500,200,0,200,1350])];
const home={x:50,z:90},drive={x:60,z:7,rx:60,rz:0},dest={x:200,z:1350};
test('tour begins on the rendered driveway and uses an interior junction',()=>{
 const path=streetTour(C,home,dest,[drive]);
 assert.equal(path[0].x,drive.x);assert.equal(path[0].z,drive.z);
 assert.ok(path[0].departure);assert.equal(path.at(-1).z,1350);
 assert.ok(path.every((p,i)=>!i||p.s>path[i-1].s));
});
test('blocked driveway starts at the connected street without crossing the lawn',()=>{
 const path=streetTour(C,home,dest,[drive],()=>true);
 assert.ok(!path[0].departure);assert.ok(Math.abs(path[0].z)<4);
});
test('no false turn onto a bridge or against a one-way street',()=>{
 const over=way([200,-500,200,0,200,1350]);over.f.ys=[0,9,0];
 assert.equal(streetTour([C[0],over],{x:0,z:0},dest,[drive]),null);
 assert.equal(streetTour([C[0],way([200,-500,200,0,200,1350],-1)],{x:0,z:0},dest,[drive]),null);
});
