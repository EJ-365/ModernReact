import {words} from './address-match.js';
const norm=s=>words(s).join(' ');
export function localSearch(geo){
  const index=[], buckets=new Map();
  function add(n,{x,z},street=false){
    index.push({key:'htx'+index.length,n,x,z,street,st:street?n:'',text:norm(n),src:street?'Street point only':'Houston'});
    const row=index[index.length-1];
    for(const token of new Set(row.text.split(' ').map(t=>t.slice(0,3)))){
      if(!buckets.has(token))buckets.set(token,[]);
      buckets.get(token).push(row);
    }
  }
  add('IAH · George Bush Intercontinental Airport',geo(29.986,-95.34));
  add('HOU · William P. Hobby Airport',geo(29.654,-95.277));
  add('EFD · Ellington Airport',geo(29.605,-95.169));
  const read=name=>fetch('/data/houston/'+name+'.json').then(r=>r.json());
  read('wiki-buildings').then(rows=>rows.forEach(b=>{if(b.n&&Number.isFinite(b.lat)&&Number.isFinite(b.lng))add(b.n,geo(b.lat,b.lng))})).catch(()=>{});
  read('pois').then(d=>d.p.forEach(([lat,lon,,n])=>add(n,geo(lat,lon)))).catch(()=>{});
  read('places').then(d=>d.p.forEach(([x,z,,n])=>add(n,{x,z}))).catch(()=>{});
  read('streets').then(async list=>{
    for(let i=0;i<list.length;i+=3500){
      for(const [n,x,z] of list.slice(i,i+3500))add(n,{x,z},true);
      await new Promise(r=>setTimeout(r,0));
    }
  }).catch(()=>{});
  return (q,streetsOnly=false)=>{
    const key=norm(q.split(',')[0]);
    if(key.length<2||/^\d+\s/.test(key))return [];
    const token=key.split(' ').find(t=>t.length>=3);
    const candidates=token?(buckets.get(token.slice(0,3))||[]):index;
    const hits=[[],[],[],[]];
    for(const r of candidates){
      if(streetsOnly&&!r.street)continue;
      const pos=r.text.indexOf(key);
      if(pos<0||pos&&r.text[pos-1]!==' ')continue;
      const group=hits[r.text===key?0:pos===0?1:r.street?3:2];
      if(group.length<12)group.push(r);
    }
    return hits.flatMap(g=>g.sort((a,b)=>a.text.length-b.text.length)).slice(0,6);
  };
}
