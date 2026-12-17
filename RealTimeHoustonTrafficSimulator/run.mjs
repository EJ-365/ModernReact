// Start the prebuilt edition with Node alone. The original Vite workflow is unchanged.
import http from 'node:http';
import {createReadStream,existsSync,statSync} from 'node:fs';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {fetchNews} from './netlify/functions/news.mjs';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const providers={
  transtar:'traffic.houstontranstar.org',openmeteo:'api.open-meteo.com',census:'geocoding.geo.census.gov',
  nominatim:'nominatim.openstreetmap.org',nws:'api.weather.gov',nhc:'www.nhc.noaa.gov',spc:'mapservices.weather.noaa.gov',
  opensky:'opensky-network.org',airplanes:'api.airplanes.live',adsblol:'api.adsb.lol',adsbfi:'opendata.adsb.fi',
  adsbdb:'api.adsbdb.com',hexdb:'hexdb.io'
};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2',
  '.woff':'font/woff','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.wasm':'application/wasm'};
const server=http.createServer(async(req,res)=>{
  const fail=code=>{res.writeHead(code);res.end()};
  try{
    if(!['GET','HEAD'].includes(req.method))return fail(405);
    if(req.headers.host!=='127.0.0.1:'+server.address().port)return fail(400);
    const u=new URL(req.url,'http://127.0.0.1');
    if(u.pathname.startsWith('/api/')){
      res.setHeader('Cache-Control','no-store');
      const [,,id,...path]=u.pathname.split('/');
      if(id==='news'){
        const articles=await fetchNews((u.searchParams.get('city')||'Houston').slice(0,80));
        res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({articles}));
      }
      if(!Object.hasOwn(providers,id))return fail(404);
      const upstream=await fetch('https://'+providers[id]+'/'+path.join('/')+u.search,{
        headers:{'User-Agent':'HoustonTrafficSimulator/1.0 (local Houston map)',Accept:req.headers.accept||'*/*'},
        signal:AbortSignal.timeout(12000)});
      const data=Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status,{'Content-Type':upstream.headers.get('content-type')||'application/json'});
      return res.end(data);
    }
    const rel=decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname).slice(1);
    for(const dir of ['ready','public']){
      const file=resolve(dir,rel);
      if(!file.startsWith(resolve(dir)+sep)||!existsSync(file)||!statSync(file).isFile())continue;
      res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');
      return createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }
    fail(404);
  }catch{fail(502)}
});
server.listen(0,'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+server.address().port+'/index.html'+(process.argv.includes('--eco')?'?eco=1&fx=off':'');
  console.log('Houston • '+url+'\nKeep this window open. Press Ctrl+C to stop.');
  if(!process.argv.includes('--no-open')){
    const cmd=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open';
    spawn(cmd,[url],{stdio:'ignore'}).on('error',()=>console.log('Open the link above in your browser.'));
  }
});
