from PIL import Image
import math,subprocess,concurrent.futures,io,json,pathlib
dest=pathlib.Path('public/data/houston/aerial')
dest.mkdir(exist_ok=True)
def download(t):
 z,x,y=t
 u=f'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'
 for _ in range(2):
  try:
   data=subprocess.check_output(['curl','-fs','--max-time','16',u])
   im=Image.open(io.BytesIO(data)).convert('RGBA')
   if im.size==(256,256): return im
  except Exception: pass
meta=[]
for z,w in [(11,10),(13,10),(15,10)]:
 n=2**z
 x=int(n*(180-95.3698)/360+.5)-w//2
 y=int(n*(1-math.asinh(math.tan(math.radians(29.7604)))/math.pi)/2+.5)-w//2
 out=Image.new('RGBA',(256*w,256*w))
 count=0
 with concurrent.futures.ThreadPoolExecutor(6) as pool:
  for i,im in enumerate(pool.map(download,[(z,x+i%w,y+i//w) for i in range(w*w)])):
   if im: out.paste(im,(256*(i%w),256*(i//w)));count+=1
   if i%10==9:print(z,i,count,flush=True)
 if count:
  out.save(dest/f'{z}.webp',quality=88)
  meta.append(dict(z=z,x=x,y=y,w=w,count=count))
  (dest/'index.json').write_text(json.dumps(meta))
