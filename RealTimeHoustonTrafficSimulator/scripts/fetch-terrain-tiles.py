import math, os, concurrent.futures as cf, urllib.request
def lng(x): return (x-60)/(59.9*1609.344)-95.3698
def lat(z): return 29.7604-(z-60)/(69*1609.344)
X0,X1,Z0,Z1=-78000,74000,-66000,82000
W,E=lng(X0),lng(X1); N,S=lat(Z0),lat(Z1)
z=13; n=2**z
def tx(l): return int((l+180)/360*n)
def ty(a): r=math.radians(a); return int((1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*n)
jobs=[(x,y) for x in range(tx(W),tx(E)+1) for y in range(ty(N),ty(S)+1)]
print(len(jobs), tx(W),tx(E),ty(N),ty(S), flush=True)
def get(j):
  x,y=j; f=f'/home/ubuntu/dem/z13/{x}_{y}.png'
  if os.path.exists(f) and os.path.getsize(f)>0: return
  for _ in range(4):
    try:
      urllib.request.urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', f); return
    except Exception as e: err=e
  print('fail',j,err)
with cf.ThreadPoolExecutor(32) as ex: list(ex.map(get,jobs))
print('done')
