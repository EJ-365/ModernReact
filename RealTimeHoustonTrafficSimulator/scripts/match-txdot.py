"""Run after fetch-txdot.py in the Simulator directory. Speed data © TxDOT GRID."""
from collections import defaultdict,Counter
import json,math,re,glob
import numpy as np
from scipy.spatial import cKDTree
roads=json.load(open('public/data/houston/roads-major.json'))['roads']
groups=defaultdict(list)
for file in glob.glob('/tmp/tx[0-9]*.json'):
 for row in json.load(open(file))['features']:
  a=row['attributes']
  if a['RDBD_TYPE'] not in ('LG','RG','KG') or not 15<=a['SPD_LMT']<=85:continue
  key=a['RTE_NM'].split('-')[0]
  for path in row['geometry']['paths']:
   p=[((x+95.3698)*59.9*1609.344+60,(29.7604-y)*69*1609.344+60) for x,y in path]
   for (x,y),(u,v) in zip(p,p[1:]):
    dx,dy=u-x,v-y
    l=math.hypot(dx,dy)
    if l<.01:continue
    n=math.ceil(l/5)
    for j in range(n):
     t=(j+.5)/n
     groups[key].append((x+dx*t,y+dy*t,dx/l,dy/l,a['SPD_LMT']))
trees={k:cKDTree(np.array(v)[:,:2]) for k,v in groups.items()}
result={}
for r in roads:
 if r['h'] not in ['motorway','trunk','primary','secondary'] or r.get('j') or re.search('frontage|service road|express lane|hov',r.get('n',''),re.I):continue
 m=re.match(r'^(I|TX|FM|US) (\d+)(?:;| Toll|$)',r.get('r',''))
 if not m:continue
 route={'I':'IH','TX':'SH','FM':'FM','US':'US'}[m[1]]+m[2].zfill(4)
 if route not in trees:continue
 p=r['p'];samples=[]
 for i in range(2,len(p),2):
  x,y=p[i-2:i];dx=p[i]-x;dy=p[i+1]-y;l=math.hypot(dx,dy)
  if l<.1:continue
  n=max(3,math.ceil(l/30))
  for j in range(n):samples.append((x+dx*(j+.5)/n,y+dy*(j+.5)/n,dx/l,dy/l))
 if not samples:continue
 dist,idx=trees[route].query(np.array(samples)[:,:2])
 matches=set()
 for d,i,(_,_,dx,dy) in zip(dist,idx,samples):
  x,y,ux,uy,mph=groups[route][i]
  if d>13 or abs(dx*ux+dy*uy)<.95:break
  matches.add(mph)
 else:
  if len(matches)==1:result[r['id']]=matches.pop()
print(len(result),Counter(result.values()))
json.dump(result,open('src/render/txdot-limits.json','w'),sort_keys=True,separators=(',',':'))
