const norm=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  .replace(/\b(street|drive|road|boulevard|avenue|parkway|freeway|lane|court|highway)\b/g,
    a=>({street:'st',drive:'dr',road:'rd',boulevard:'blvd',avenue:'ave',parkway:'pkwy',freeway:'fwy',lane:'ln',court:'ct',highway:'hwy'})[a]);

export function localSearch(geo){
  const index=[];
  function add(n,{x,z},street=false){
    index.push({key:'htx'+index.length,n,x,z,street,st:street?n:'',text:norm(n),src:street?'Street point only':'Houston'});
  }
  add('IAH · George Bush Intercontinental Airport',geo(29.986,-95.34));
  add('HOU · William P. Hobby Airport',geo(29.654,-95.277));
  add('EFD · Ellington Airport',geo(29.605,-95.169));
  const read=name=>fetch('/data/houston/'+name+'.json').then(r=>r.json());
  read('wiki-buildings').then(rows=>rows.forEach(b=>{if(b.n&&Number.isFinite(b.lat)&&Number.isFinite(b.lng))add(b.n,geo(b.lat,b.lng))})).catch(()=>{});
  read('pois').then(d=>d.p.forEach(([lat,lon,,n])=>add(n,geo(lat,lon)))).catch(()=>{});
  read('places').then(d=>d.p.forEach(([x,z,,n])=>add(n,{x,z}))).catch(()=>{});
  read('streets').then(async list=>{
    for(let i=0;i<list.length;i+=2000){
      for(const [n,x,z] of list.slice(i,i+2000))add(n,{x,z},true);
      await new Promise(r=>setTimeout(r,12));
    }
  }).catch(()=>{});
  return q=>{
    const key=norm(q.split(',')[0]).replace(/^(north|south|east|west) /,s=>s[0]+' ');
    if(key.length<3||/^\d+\s/.test(key))return [];
    const hits=[[],[],[],[]];
    for(const r of index){
      const pos=r.text.indexOf(key);
      if(pos<0)continue;
      const group=hits[r.text===key?0:pos===0?1:r.street?3:2];
      if(group.length<6)group.push(r);
    }
    return hits.flat().slice(0,6);
  };
}
