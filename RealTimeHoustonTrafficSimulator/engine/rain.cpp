// Packed world-space positions and line segments. No per-frame allocation.
static constexpr int cap=6200;
static float input[3*cap], lines[6*cap];
static unsigned hits[cap];
extern "C" float* drops(){return input;}
extern "C" float* output(){return lines;}
extern "C" unsigned* impacts(){return hits;}
static double wrap(double x,double d){if(x>=0&&x<d)return x;return x-__builtin_floor(x/d)*d;}
extern "C" int step(int n,double ex,double ez,double height,double dt,double intensity,
                    double wx,double wz,double reach,double burst){
 if(n<0||n>cap)return -1;
 int count=0;
 for(int i=0;i<n;++i){
    const double span=i%4==0?reach*.53:reach;
    const double floor=height-span*.45>.4?height-span*.45:.4;
    const double speed=(4.1+intensity*5.4)*(.6+((i*83)%211)/352.)*burst;
    double fall=speed*dt,old=input[3*i+1];
    double x=ex+wrap(input[3*i]+wx*fall-ex+span*.5,span)-span*.5;
    double z=ez+wrap(input[3*i+2]+wz*fall-ez+span*.5,span)-span*.5;
    double y=floor+wrap(old-fall-floor,span*.88);
    if(floor==.4&&old>=floor&&old-fall<floor)hits[count++]=i;
    double s=span/28.,len=speed*(.036+.036*intensity)*(s>3?3:s<.78?.78:s);
    lines[6*i]=input[3*i]=x;lines[6*i+1]=input[3*i+1]=y;lines[6*i+2]=input[3*i+2]=z;
    lines[6*i+3]=x-wx*len;lines[6*i+4]=y+len;lines[6*i+5]=z-wz*len;
 }
 return count;
}
