import urllib.request,urllib.parse,json
base='https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_Speed_Limits/FeatureServer/0/query?'
for i in range(0,20000,2000):
 q=dict(geometry='-96.05,29.25,-94.75,30.3',geometryType='esriGeometryEnvelope',inSR=4326,spatialRel='esriSpatialRelIntersects',outFields='RTE_NM,RDBD_TYPE,SPD_LMT,ASSET_NM,EXT_DATE',outSR=4326,where='SPD_LMT>0',f='json',resultOffset=i,resultRecordCount=2000,orderByFields='OBJECTID',geometryPrecision=6)
 data=urllib.request.urlopen(base+urllib.parse.urlencode(q),timeout=50).read()
 open('/tmp/tx%d.json'%i,'wb').write(data);d=json.loads(data);print(i,len(data),len(d.get('features',[])),str(d.get('error'))[:180],flush=True)
 if not d.get('exceededTransferLimit'):break
