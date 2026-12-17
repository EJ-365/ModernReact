// Input: US Microsoft GlobalMLBuildingFootprints quadkeys 023130131, 023130133, 023130311, 023131020..023131023, 023131200..023131201.
// Build with g++ -O3 scripts/blocks.cpp -o blocks, pipe GeoJSON lines on stdin.
// Little-endian format. Each 4 km file contains 12-byte records sorted into 1 km cells.
#include <iostream>
#include <vector>
#include <cmath>
#include <algorithm>
#include <map>
#include <cstring>
#include <cstdint>
#include <fstream>
using namespace std;
struct Pt{double x,z;};
struct Row{uint16_t x,z,w,d,a,h;};
map<pair<int,int>,vector<Row>> dataH;
int main(){
 ios::sync_with_stdio(false); cin.tie(nullptr);
 string l; int count=0;
 while(getline(cin,l)){
 auto off=l.find("[[[");if(off==string::npos)continue;
 const char *p=l.c_str()+off+2;vector<Pt> v;
 double len=0,ca=0,sa=0,area=0;
 while(*p=='['){
 char *end;double x=(strtod(p+1,&end)+95.3698)*59.9*1609.344+60;
 if(*end!=',')break;
 double z=(29.7604-strtod(end+1,&end))*69*1609.344+60;
 if(abs(x)>76500||abs(z)>76500)break;
 if(!v.empty()){double dx=x-v.back().x,dz=z-v.back().z,r=hypot(dx,dz);
 area+=x*v.back().z-z*v.back().x;
 if(r>len){len=r;ca=dx/r;sa=dz/r;}}
 v.push_back({x,z});if(*end!=']'||end[1]!=',')break;
 p=end+2;while(*p==' ')p++;
 }
 if(v.size()<4||len<3||abs(area)<48||v.front().x!=v.back().x||v.front().z!=v.back().z)continue;
 double u=1e8,U=-u,b=u,B=-u;
 for(auto t:v){double a=t.x*ca+t.z*sa,c=t.z*ca-t.x*sa;u=min(u,a);U=max(U,a);b=min(b,c);B=max(B,c);}
 double x=((U+u)*ca-(B+b)*sa)/2,z=((U+u)*sa+(B+b)*ca)/2;
 int i=floor(x/4000),j=floor(z/4000);
 if(i< -18||i>16||j< -15||j>18)continue;
 double w=U-u,d=B-b,ang=-atan2(sa,ca);
 if(w<3||d<3||max(w,d)>520)continue;
 if(w>d){swap(w,d);ang+=M_PI/2;}
 double k=sqrt(min(1.,abs(area)/(2*w*d)));
 auto h=l.find("\"height\":");double H=h==string::npos?0:atof(l.c_str()+h+9);
 dataH[{i,j}].push_back({uint16_t(round((x-i*4000)*10)),uint16_t(round((z-j*4000)*10)),uint16_t(round(w*k*10)),uint16_t(round(d*k*10)),uint16_t(round(fmod(ang+M_PI*2,M_PI)*20000)),uint16_t(round(clamp(H,0.,400.)*10))});count++;
 }
 for(auto& [k,rows]:dataH){
 auto cell=[](Row r){return r.x/10000+4*(r.z/10000);};
 sort(rows.begin(),rows.end(),[&](Row a,Row b){return cell(a)<cell(b);});
 ofstream out("public/data/houston/blocks/"+to_string(k.first)+"_"+to_string(k.second)+".bin",ios::binary);
 out.write((char*)rows.data(),rows.size()*sizeof(Row));
 }
 cout<<count<<" buildings, "<<dataH.size()<<" tiles\n";
}
