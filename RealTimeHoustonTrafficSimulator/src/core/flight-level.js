// Planned simulator levels, in feet. Leave room for climb and descent.
const limits={b737:41000,b747:43000,b787:43000,b777:43000,b757:41000,b767:43000,
 a320:39000,a321:39000,a330:41000,a350:43000,a380:43000,e175:41000,a220:41000,
 fighter:50000,b2:50000,c130:28000,prop:13000,heli:10000,g650:51000,gl75:51000,lj75:45000,c68a:45000,conc:60000};
export function ceilingFt(model){return limits[model]||39000}
export function routeLevel(km,model,east=true){
 const cap=Math.min(ceilingFt(model),km<800?37000:km<1700?39000:km<3500?41000:43000);
 let level=Math.min(cap/1000,Math.max(4,Math.round(km*.08)));
 if(level%2!==Number(east))level--;
 return level*1000;
}
