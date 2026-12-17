"""Compact representative points on named Houston roads. OSM, ODbL."""
import json,pathlib,collections
base=pathlib.Path('public/data/houston')
roads=collections.defaultdict(list)
for file in [base/'roads-major.json',*sorted((base/'tiles/local').glob('*.json')),*sorted((base/'tiles/minor').glob('*.json'))]:
 for r in json.loads(file.read_text())['roads']:
  if not r.get('n'):continue
  p=r['p']
  roads[r['n']].extend(zip(p[::2],p[1::2]))
out=[]
for name,pts in sorted(roads.items()):
 x,z=[sum(a)/len(a) for a in zip(*pts)]
 u,v=min(pts,key=lambda p:(p[0]-x)**2+(p[1]-z)**2)
 out.append([name,round(u),round(v)])
(base/'streets.json').write_text(json.dumps(out,separators=(',',':')))
print(len(out))
