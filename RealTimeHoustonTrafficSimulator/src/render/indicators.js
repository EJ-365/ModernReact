// Lane zero is the rightmost lane. Vehicles face +Z, so +X is driver left.
export function signal(v,from,to,now=performance.now()){
 if(from===to)return;
 v.turnSide=Math.sign(to-from);v.turnAt=now;
}
export function flashing(v,now){
 return v?.turnSide&&now-v.turnAt>=0&&(now-v.turnAt)%680<340?v.turnSide:0;
}
