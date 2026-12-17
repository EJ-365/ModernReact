import fs from 'node:fs';
const file='public/data/houston/pois.json';
const data=JSON.parse(fs.readFileSync(file)),b=JSON.parse(fs.readFileSync('public/data/cities/houston/buildings.json'));
const add=(lat,lon,c,n)=>{
 if(data.p.some(([y,x,k,name])=>Math.hypot(y-lat,x-lon)<.001&&(name===n||k==='worship'&&c===k)))return;
 data.p.push([+lat.toFixed(6),+lon.toFixed(6),c,n,0]);
}
for(const [,,,,name,ring] of b.buildings){
 if(!name||!ring?.length||/garage|engineering|baker kitchen|cathedral centre/i.test(name))continue;
 const c=/church|cathedral/i.test(name)?'worship':/grill|steakhouse|cafe|café|burger|kitchen|taco|restaurant|pizza|sushi|barbecue|pappas bbq|diner/i.test(name)?'food':/transit center/i.test(name)?'transit':null;
 if(!c)continue;
 let a=0,x=0,y=0;
 for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
 const cross=ring[j]*ring[i+1]-ring[i]*ring[j+1];
 a+=cross;x+=cross*(ring[j]+ring[i]);y+=cross*(ring[j+1]+ring[i+1]);
 }
 if(a)add(b.origin[0]+b.q*x/(3*a),b.origin[1]+b.q*y/(3*a),c,name);
}
for(const p of JSON.parse(fs.readFileSync('public/data/houston/wiki-buildings.json'))){
 if(/church|cathedral/i.test(p.n))add(p.lat,p.lng,'worship',p.n);
 if(/^(Empire Cafe|Ranosh Cafe)$/.test(p.n))add(p.lat,p.lng,'food',p.n);
}
console.log(data.p.length,data.p.find(x=>x[3]==='China Garden Restaurant'));
fs.writeFileSync(file,JSON.stringify(data));
