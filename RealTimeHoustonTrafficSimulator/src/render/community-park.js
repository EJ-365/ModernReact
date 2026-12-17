// Two surveyed court outlines in the land tile. Other amenities are illustrative,
// based on Fort Bend County MUD 25's 2011 inventory, section E.
export function communityPark(k=1){
  const boxes=[],trees=[];
  const put=(x,z,w,d,h,c,y=.17,r=0)=>boxes.push({x:x-29000,z:z+13500,sx:w,sz:d,sy:h,y:y*k,c,r});
  const white=0xf1eee2,metal=0x344746,walk=0xc4b59c;
  put(2,12,30,34,.06,0x417764);
  for(const x of [-4.2,10.2]){
    put(x,12,11,23.8,.04,0x356886,.24);
    for(const side of [-1,1]){
      for(const dx of [4.11,5.46])put(x+dx*side,12,.095,23.8,.024,white,.29);
      put(x,12+side*11.85,11,.1,.024,white,.29);
      put(x,12+side*6.4,8.2,.1,.024,white,.29);
      put(x+6*side,12,.13,.13,1.09,metal,.25);
    }
    put(x,12,.09,12.8,.024,white,.29);
    for(let h=.38;h<1.21;h+=.17)put(x,12,12,.045,.045,metal,h);
    put(x,12,12,.07,.08,white,1.22);
  }
  for(const z of [-5,29]){
    for(let x=-13;x<=17;x+=3)put(x,z,.11,.11,3.2,metal);
    put(2,z,30,.1,.1,metal,3.3);
  }
  // Main pool, wading pool and deck
  put(42,20,29,35,.1,walk);
  put(40,16,17,22,.06,white,.28);
  put(40,16,16,21,.04,0x34b7c2,.35);
  for(let i=-1;i<=1;i++)put(40+i*4,16,.14,18,.018,0x267e9c,.401);
  put(47,32,7,6,.05,white,.28);put(47,32,6,5,.04,0x58c4cb,.34);
  for(const x of [27.5,56.5]){
    for(let z=2.5;z<=37.5;z+=2.5)put(x,z,.11,.11,1.55,metal);
    put(x,20,.1,35,.1,metal,1.6);
    for(const z of [2.5,37.5])put((x+42)/2,z,29/2,.11,.11,metal,1.6);
  }
  for(const z of [9,15,21,27]){
    put(52,z,1,2,.32,white,.3);put(52,z-1,1,.15,.87,0x337b99,.3);
  }
  for(const x of [-19,22,61])put(x,18,1.7,78,.06,walk);
  for(const z of [-21,44])put(21,z,80,1.7,.06,walk);
  put(22,57,11,1.6,.06,walk);
  put(3,-46,21,15,.1,0xbb9168);
  for(const x of [-3,3]){
    for(const i of [-1,1])for(const j of [-1,1])put(x+i,-46+j,.17,.17,3.5,metal);
    put(x,-46,2.9,2.9,.44,0x216c70,3.5);
    put(x,-46,2.4,2.4,.32,0xe2ab43,1.45);
    for(let j=0;j<7;j++)put(x,-44.5+j*.52,1.1,.59,.21,0xd66831,1.42-j*.18);
  }
  put(0,-46,4,1.5,.25,walk,1.55);
  for(const x of [-16,23,57])for(const z of [-15,40]){
    put(x,z,2,.55,.36,0x83543b);put(x,z-.26,2,.09,.55,0x83543b,.47);
  }
  for(const x of [-22,64])for(let i=0;i<10;i++){
    const size=2.7+(i%4)*.33;
    trees.push({x:x-29000,z:13424+i*12,sx:size,sz:size,sy:size*.96,c:i%2?0x467339:0x365a27,r:i});
  }
  return {boxes,trees};
}
