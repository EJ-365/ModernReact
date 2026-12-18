import * as T from 'three';

// The three surveyed rings start on different corners. Orient them along the
// shared ridge, preserving the block's real rotation and the adjoining hall.
const starts=new Map([[238,1],[194,2],[134,0]]);
export function tcSection(h,ring,col){
  return col==='#ad5447'&&[238,194,134,40].includes(h)&&ring[0]>=20&&ring[0]<=60&&ring[1]>=310&&ring[1]<=355;
}
export function graniteMaterial(tex,aniso){
  function sheet(night){
    const c=document.createElement('canvas');c.width=c.height=512;
    const g=c.getContext('2d');
    if(night){
      // Sixteen floors of clustered office suites. Window lights are baked
      // into this sheet once, so no lights or random noise run per frame.
      g.fillStyle='#302328';g.fillRect(0,0,512,512);
      for(let f=0;f<16;f++)for(let b=0;b<16;b++){
        const x=b*32,y=f*32;
        const suite=Math.floor((b+f%3)/3);
        const level=(f*37+suite*17+f*suite*11)%101;
        const r=(f*29+b*31+13*f*b)%97;
        g.fillStyle='#462e26';g.fillRect(x+2,y,3,32);
        g.fillStyle='#392523';g.fillRect(x+4,y+27,23,2);
        g.fillStyle='#171922';g.fillRect(x+7,y+5,19,21);
        if((level<16&&r<79)||r<2){
          g.fillStyle=level%4===0?'#656874':r<42?'#85633f':'#725239';
          g.fillRect(x+8,y+6,17,19);
          g.fillStyle='#251e20';g.fillRect(x+16,y+6,1,19);
          if(r%3===0)g.fillRect(x+8,y+6,17,6);
        }
      }
      return tex(c,aniso);
    }
    g.fillStyle='#79483f';g.fillRect(0,0,512,512);
    for(let f=0;f<8;f++)for(let b=0;b<8;b++){
      const x=b*64,y=f*64,r=(f*41+b*17+b*f*7)%97;
      g.fillStyle='#533533';g.fillRect(x,y,6,64);
      g.fillStyle='#a17160';g.fillRect(x+6,y,4,64);
      g.fillStyle='#3e2e30';g.fillRect(x+12,y+7,42,47);
      const glass=g.createLinearGradient(x,y+10,x,y+52);
      glass.addColorStop(0,r<65?'#405262':'#364654');glass.addColorStop(1,'#17202a');
      g.fillStyle=glass;g.fillRect(x+15,y+11,36,41);
      g.fillStyle='#936354';g.fillRect(x+10,y+54,46,3);
      g.fillStyle='#1c222a';g.fillRect(x+32,y+11,2,41);
    }
    return tex(c,aniso);
  }
  const material=new T.MeshLambertMaterial({map:sheet(false),emissiveMap:sheet(true),emissive:0xffedda,emissiveIntensity:0,vertexColors:true});
  material.emissiveMap?.repeat.set(.5,.5);
  material.userData.tcGranite=true;
  material.userData.nightStrength=.46;
  return material;
}
export function gables({h,hs,ring,sign,B,R,walls,roof}){
  const i=starts.get(h),[a,b,c,d]=[0,1,2,3].map(j=>ring[(i+j)%4]);
  const step=5.35*hs,tip=3.3*hs,peak=h*hs-tip;
  const count=7,stone=[.93,.92,.94],metal=[.33,.27,.23];
  const lerp=(u,v,t)=>u.clone().lerp(v,t);
  for(let j=0;j<=count;j++){
    const t=j/(count*2+1);
    const row=[lerp(a,b,t),lerp(b,a,t),lerp(c,d,t),lerp(d,c,t)];
    const top=peak-(count-j)*step;
    walls(B,row,sign,j?top-step:.03,top,stone,0);
    roof(R,row,[],top,metal);
    // Finials and raised granite piers follow both edges of every stair.
    for(let k=0;k<4;k++){
      const v=row[k],u=row[k^1],w=row[3-k];
      const along=u.clone().sub(v).normalize(),back=w.clone().sub(v).normalize();
      const at=(x,z)=>v.clone().addScaledVector(along,x*hs).addScaledVector(back,z*hs);
      const base=[at(-.18,-.18),at(.68,-.18),at(.68,.68),at(-.18,.68)];
      if(k%2)base.reverse();
      const apex=base.map(q=>q.clone().lerp(at(.25,.25),.97));
      walls(R,base,sign,top-step,top,[.215,.081,.059],0);
      walls(R,base,sign,top,top+tip,[.32,.19,.105],0,null,null,apex);
    }
  }
}
