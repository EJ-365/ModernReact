// Camera targets use the same metre grid as the road and residential tiles.
export const closeUps=[
 ['postoakblvd','Post Oak Boulevard · Uptown',-8738,1995,195,.27],
 ['tanglewoodhomes','Tanglewood · Post Oak estates',-9797,510,150,-.73],
 ['broadoakshomes','Broad Oaks · Woodway',-9975,-533,135,.9],
 ['riveroakshomes','River Oaks · Boulevard',-5407,1290,180,.15],
 ['lazylane','River Oaks · Lazy Lane',-4793,700,140,.63],
 ['pineypointhomes','Piney Point · Memorial Villages',-14162,290,190,-.52],
 ['heightshomes','Heights Boulevard · Bungalows',-2636,-3670,165,.19],
 ['gulftonhomes','Gulfton · Apartments',-11110,5000,240,-.8],
 ['marketdistrict','Downtown · Market Square',779,-194,285,.44],
 ['midtownmain','Midtown · Main Street',-486,1910,285,-.6]
];
// Soft boundaries guide architectural details only. Heights/footprints are retained.
export function residentialStyle(x,z,w,d,h){
 if(x<-8240&&x>-11050&&z>-1190&&z<1670&&w>=12&&d>=11&&w*d>=205&&w*d<=1340&&h<11&&Math.max(w/d,d/w)<2.55)
   return z<0?'broad':'tanglewood';
 if(x<-10500&&x>-14500&&z>4020&&z<6860&&w*d>480&&h<16&&Math.max(w,d)<130)return 'garden';
 if(w*d<410&&h<8&&w>7&&d>7){
   if(x>-4750&&x<-1380&&z<-1860&&z>-5950)return 'heights';
   if(x>-4570&&x<-1620&&z>1090&&z<3670)return 'montrose';
 }
 return '';
}
export function urbanStyle(lat,lon,kind,span,name,seed,fallback){
 if(kind!=='low')return fallback;
 if(name==='The Galleria')return 3;
 if(name)return fallback;
 if(lat>29.758&&lat<29.7655&&lon>-95.3665&&lon<-95.3555)return span>14&&seed<.72?3:0;
 if(lat<29.753&&lat>29.728&&lon>-95.389&&lon<-95.368)return span<17?2:seed<.56?3:1;
 if(lat>29.733&&lat<29.765&&lon>-95.475&&lon<-95.448)return span<19?2:seed<.52?1:3;
 if(lat>29.733&&lat<29.763&&lon>-95.351&&lon<-95.314&&span>25)return 0;
 return fallback;
}
