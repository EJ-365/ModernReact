// Each road is a vertex. Its outgoing edges are a contiguous range in
// the next intersection's bucket. All costs use f64 seconds.
use std::cell::RefCell;
#[repr(C)]
#[derive(Default,Clone,Copy)]
struct Road { cost:f64, begin:u32, end:u32, goal:u32, reserved:u32 }
#[derive(Default)]
struct Graph {
    roads:Vec<Road>, dist:Vec<f64>, prev:Vec<u32>,
    heap:Vec<(f64,usize)>, path:Vec<u32>
}
impl Graph {
    fn push(&mut self, entry:(f64,usize)) {
        let h=&mut self.heap;
        let mut i=h.len(); h.push(entry);
        while i>0 {
            let p=(i-1)/2;
            if h[p].0<=entry.0 {break}
            h[i]=h[p]; i=p;
        }
        h[i]=entry;
    }
    fn pop(&mut self)->(f64,usize) {
        let h=&mut self.heap;
        let top=h.swap_remove(0);
        let mut i=0;
        while 2*i+1<h.len(){
            let mut j=2*i+1;
            if j+1<h.len() && h[j+1].0<h[j].0 {j+=1}
            if h[i].0<=h[j].0 {break}
            h.swap(i,j);i=j;
        }
        top
    }
    fn solve(&mut self,start:usize)->usize {
        let n=self.roads.len();
        if start>=n{return 0}
        self.dist.resize(n,f64::INFINITY); self.dist.fill(f64::INFINITY);
        self.prev.resize(n,0); self.heap.clear(); self.path.clear();
        self.dist[start]=0.; self.push((0.,start));
        while !self.heap.is_empty(){
            let (d,i)=self.pop();
            if d>self.dist[i]{continue}
            let r=self.roads[i];
            if r.goal!=0 {
                let mut x=i;
                loop {
                    self.path.push(x as u32);
                    if x==start {break}
                    x=self.prev[x] as usize;
                }
                return self.path.len()
            }
            for j in r.begin as usize..(r.end as usize).min(n){
                let w=self.roads[j].cost;
                let v=d+w;
                if w>=0. && v<1e11 && v<self.dist[j] {
                    self.dist[j]=v;self.prev[j]=i as u32;self.push((v,j));
                }
            }
        }
        0
    }
}
thread_local!{
    static GRAPH:RefCell<Graph>=RefCell::new(Graph::default());
    static SCREEN:RefCell<std::collections::BTreeMap<u32,Vec<f32>>>=RefCell::new(Default::default());
}
#[no_mangle]
pub extern "C" fn roads(n:usize)->*mut u8 {
    if n>350000{return std::ptr::null_mut()}
    GRAPH.with(|g|{let mut g=g.borrow_mut();g.roads.resize(n,Road::default());g.roads.as_mut_ptr().cast()})
}
#[no_mangle]
pub extern "C" fn solve(start:usize)->usize{GRAPH.with(|g|g.borrow_mut().solve(start))}
#[no_mangle]
pub extern "C" fn path()->*const u32 {GRAPH.with(|g|g.borrow().path.as_ptr())}
#[no_mangle]
pub extern "C" fn spheres(key:u32,n:usize)->*mut f32{
    SCREEN.with(|s|{
        let mut map=s.borrow_mut();
        if n==0 {map.remove(&key);return std::ptr::null_mut()}
        if n>262144 || map.values().map(Vec::len).sum::<usize>()+5*n>5*524288 {
            return std::ptr::null_mut()
        }
        let a=map.entry(key).or_default();
        a.resize(5*n,0.);
        a.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn visible(key:u32,x:f64,y:f64,z:f64,far:f64,k:f64)->usize{
    SCREEN.with(|s|{
        let mut map=s.borrow_mut();
        let Some(a)=map.get_mut(&key) else{return 0};
        let n=a.len()/5;
        let (xs,a)=a.split_at_mut(n);
        let (ys,a)=a.split_at_mut(n);
        let (zs,a)=a.split_at_mut(n);
        let (rs,out)=a.split_at_mut(n);
        let mut count=0;
        for i in 0..n{
            let dx=xs[i] as f64-x;let dy=ys[i] as f64-y;let dz=zs[i] as f64-z;
            let r=rs[i] as f64;let reach=r+far.min(r*k);
            if dx*dx+dy*dy+dz*dz>reach*reach{continue}
            out[count]=i as f32; count+=1;
        }
        count
    })
}

// Intelligent Driver Model. Update vehicles sequentially so each driver
// reacts to the leader's most recent motion. Bit 0 = stop, bit 1 = tour.
#[no_mangle]
pub extern "C" fn follow(v:f64,target:f64,gap:f64,leader:f64,headway:f64,
                         clearance:f64,accel:f64,mode:u32)->f64 {
    let tour=mode&2!=0;
    let comfort=if tour {3.2} else {2.8};
    let distance=gap.max(if tour {0.5}else{0.1});
    let desired=clearance+(v*headway+v*(v-leader)/(2.0*(accel*comfort).sqrt())).max(0.0);
    let square=(v/target)*(v/target);
    let braking=desired/distance;
    let raw=accel*(1.0-square*square-braking*braking);
    if tour {return raw.max(-7.0)}
    let adjusted=if mode&1!=0 && leader==0.0 && v>1.0 {
        raw.min(-v*v/(2.0*(distance-1.8).max(0.5)))
    } else {raw};
    adjusted.max(-9.0)
}
const MAX_POINTS:usize=8192;
thread_local! {
    static INPUT:RefCell<Vec<f64>>=RefCell::new(vec![0.;MAX_POINTS*2]);
    static OUTPUT:RefCell<Vec<f32>>=RefCell::new(vec![0.;MAX_POINTS*4]);
}
#[no_mangle]
pub extern "C" fn points()->*mut f64{INPUT.with(|p|p.borrow_mut().as_mut_ptr())}
#[no_mangle]
pub extern "C" fn road_frame(n:usize)->*const f32{
    if n<2||n>MAX_POINTS{return std::ptr::null()}
    INPUT.with(|input| OUTPUT.with(|output|{
        let p=input.borrow();
        let mut a=output.borrow_mut();
        let (mut ax,mut az)=(0.,0.);
        a[n*3]=0.;
        for i in 0..n {
            let (mut bx,mut bz)=(0.,0.);
            if i+1<n {
                let dx=p[2*i+2]-p[2*i];let dz=p[2*i+3]-p[2*i+1];
                let length=(dx*dx+dz*dz).sqrt();
                if length>0. {bx=dx/length;bz=dz/length}
                a[n*3+i+1]=(a[n*3+i] as f64+length) as f32;
            }
            let (tx,tz)=(ax+bx,az+bz);
            let norm=(tx*tx+tz*tz).sqrt();
            let d=if norm>0. {norm}else{1.};
            a[i]=(-tz/d) as f32;
            a[n+i]=(tx/d) as f32;
            let (sx,sz)=if i==0 {(bx,bz)}else{(ax,az)};
            let dot=-(a[i] as f64)*sz+(a[n+i] as f64)*sx;
            a[2*n+i]=(1./dot.abs().max(0.5)) as f32;
            ax=bx;az=bz;
        }
        a.as_ptr()
    }))
}
