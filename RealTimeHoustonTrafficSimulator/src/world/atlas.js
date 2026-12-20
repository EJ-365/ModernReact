import * as T from 'three';
import states from './states.json' with {type:'json'};
export const regions=states.map(([name,lat,lng])=>({name,lat,lng,state:true}));
const norm=s=>s.replace(/[ʻ’']/g,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function matches(cities,q,scope){
 const raw=norm(q.trim()),query=raw==='ak'?'alaska':raw==='hi'?'hawaii':raw;
 const pool=scope==='states'?regions:scope==='cities'?cities:[...cities,...regions];
 return pool.filter(c=>norm(c.state?c.name:[c.name,c.region,c.country,c.apt.code].join(' ')).includes(query))
   .sort((a,b)=>Number(norm(b.name)===query)-Number(norm(a.name)===query)||a.name.localeCompare(b.name));
}
export function atlasLines(scene,vector){
 const group=new T.Group();scene.add(group);
 let loaded=false,disposed=false;
 function init(){
   loaded=true;
   import('./borders.json').then(({default:layers})=>{
    if(disposed)return;
    layers.forEach((rings,i)=>{
      const pos=[];
      for(const ring of rings)for(let k=2;k<ring.length;k+=2){
        const x=ring[k-2],y=ring[k-1],dx=ring[k]-x,dy=ring[k+1]-y;
        if(Math.abs(dx)>180)continue;
        const n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)));
        for(let j=0;j<n;j++)for(let t=j;t<=j+1;t++){
          const v=vector(y+dy*t/n,x+dx*t/n,6372.1);
          pos.push(v.x,v.y,v.z);
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      const lines=new T.LineSegments(g,new T.LineBasicMaterial({color:i?0xffd392:0xcce9ff,transparent:true,opacity:i?.53:.31,depthWrite:false}));
      lines.renderOrder=6;group.add(lines);
    });
   }).catch(()=>{loaded=false});
 }
 return {update(alt,enabled){
   group.visible=enabled&&alt>110&&alt<21500;
   if(group.visible&&!loaded)init();
   if(group.children[1])group.children[1].visible=alt<10500;
 },dispose(){disposed=true}};
}
