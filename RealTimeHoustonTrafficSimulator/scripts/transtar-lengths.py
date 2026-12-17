import re,subprocess,concurrent.futures,json,html,pathlib
url='https://traffic.houstontranstar.org/textreports/routedata.aspx'
def fetch(f):
 p=pathlib.Path('/tmp/corridors/'+(f or 'main').replace('/','_'))
 if not p.is_file():
  subprocess.run(['curl','-sSL','--max-time','25',url+('?fac='+f if f else ''),'-o',str(p)])
 return p.read_text(errors='ignore') if p.exists() else ''
def read(f):
 out={}
 for chunk in fetch(f).split("class='panel-heading'")[1:]:
  heading=re.search(r'<strong>.*?/>\s*([^<]+)</strong>',chunk)
  if not heading:continue
  for link,length in re.findall(r"<tr><td[^>]*>([^<]+)</td><td>([\d.]+) miles",chunk):
   key=html.unescape(heading[1].strip()+' from '+link.strip()).lower()
   out[key]=float(length)
 return out
files=set(re.findall(r'routedata.aspx\?fac=([^"]+)"',fetch('')))
out=read('')
with concurrent.futures.ThreadPoolExecutor(4) as pool:
 for m in pool.map(read,files):out.update(m)
print(len(out),len(files))
if out:open('src/feeds/lengths.json','w').write(json.dumps(out,sort_keys=True,indent=1))
