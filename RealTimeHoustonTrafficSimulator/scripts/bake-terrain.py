import math, glob, json, os, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
Z=13; n=2**Z; TX0,TX1,TY0,TY1=1907,1943,3370,3405
H=(TY1-TY0+1)*256; Wd=(TX1-TX0+1)*256
mos=np.zeros((H,Wd),np.float32)
for f in glob.glob('/home/ubuntu/dem/z13/*.png'):
  x,y=map(int,os.path.basename(f)[:-4].split('_'))
  a=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
  mos[(y-TY0)*256:(y-TY0+1)*256,(x-TX0)*256:(x-TX0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
X0,X1,Z0,Z1,CELL=-78000,74000,-66000,82000,40.0
xs=np.arange(X0,X1,CELL)+CELL/2; zs=np.arange(Z0,Z1,CELL)+CELL/2
lng=(xs-60)/(59.9*1609.344)-95.3698; lat=29.7604-(zs-60)/(69*1609.344)
px=(lng+180)/360*n*256-TX0*256
r=np.radians(lat); py=(1-np.log(np.tan(r)+1/np.cos(r))/math.pi)/2*n*256-TY0*256
PX,PY=np.meshgrid(px-0.5,py-0.5)
elev=nd.map_coordinates(mos,[PY,PX],order=1,mode='nearest').astype(np.float32)
del mos
elev=np.maximum(elev,0.0)
print('grid',elev.shape,'elev min/max',elev.min(),elev.max(), 'pct',np.percentile(elev,[1,50,99]))
# upland surface: 75th percentile over ~1 km, at 200 m, smoothed
f=5; sm=elev[:elev.shape[0]//f*f,:elev.shape[1]//f*f].reshape(elev.shape[0]//f,f,elev.shape[1]//f,f).mean((1,3))
up=nd.percentile_filter(sm,75,size=7); up=nd.gaussian_filter(up,2.0)
up=nd.zoom(up,(elev.shape[0]/up.shape[0],elev.shape[1]/up.shape[1]),order=1)
up=up[:elev.shape[0],:elev.shape[1]]
rel=elev-up
rel=np.minimum(0,rel+0.7); rel=np.maximum(rel,-15.5)
rel=nd.gaussian_filter(rel,0.6)
# at-grade road mask (bridges/tunnels excluded)
img=Image.new('L',(len(xs),len(zs)),0); d=ImageDraw.Draw(img)
def draw(roads):
  for rd in roads:
    if rd.get('b') or rd.get('t'): continue
    p=rd['p']; pts=[((p[i]-X0)/CELL,(p[i+1]-Z0)/CELL) for i in range(0,len(p),2)]
    if len(pts)>1: d.line(pts,fill=255,width=max(1,int(rd.get('w',7)/CELL+1.5)))
draw(json.load(open('/home/ubuntu/repos/hts/public/data/houston/roads-major.json'))['roads'])
for lay in ('minor','local'):
  for f in glob.glob(f'/home/ubuntu/repos/hts/public/data/houston/tiles/{lay}/*.json'):
    draw(json.load(open(f))['roads'])
mask=np.asarray(img).astype(np.float32)/255
mask=nd.gaussian_filter(np.maximum(mask,nd.maximum_filter(mask,3)*0.85),1.0)
rel=rel*(1-np.clip(mask*1.3,0,1))
print('relief stats', rel.min(), (rel<-1).mean(), (rel<-4).mean())
os.makedirs('/home/ubuntu/repos/hts/public/data/houston/terrain',exist_ok=True)
Image.fromarray(np.clip(np.round(-rel*16),0,255).astype(np.uint8)).save('/home/ubuntu/repos/hts/public/data/houston/terrain/relief.png',optimize=True)
# absolute elevation (HUD), 400 m, decimetres in a 16-bit png
ab=nd.zoom(elev,0.1,order=1)
np.clip(np.round(ab*10),-32000,32000).astype('<i2').tofile('/home/ubuntu/repos/hts/public/data/houston/terrain/elev.bin')
json.dump({'v':1,'source':'Mapzen/AWS Terrain Tiles (USGS 3DEP/NED), z13','relief':{'x0':X0,'z0':Z0,'cell':CELL,'w':len(xs),'h':len(zs),'scale':-1/16},
  'elev':{'x0':X0,'z0':Z0,'cell':CELL*10,'w':ab.shape[1],'h':ab.shape[0],'scale':0.1,'file':'elev.bin'}},open('/home/ubuntu/repos/hts/public/data/houston/terrain/index.json','w'))
print('saved',ab.shape)
