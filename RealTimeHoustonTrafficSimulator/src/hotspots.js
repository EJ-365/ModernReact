export function trafficSummary(stats) {
  if (stats?.hot) return stats.hot;
  return Number.isFinite(stats?.congPct) ? 'No heavy traffic reported' : 'Waiting for traffic data';
}

export function modeledSlowdown(sample,area){
  const road=sample.road;
  if(!road && sample.ratio>0.58)return null;
  const place=area(road);
  const heading=road && Math.atan2(road.fx,-road.fz);
  const dir=road && Number.isFinite(heading) && Math.hypot(road.fx,road.fz)>.7
    ? ['N','NE','E','SE','S','SW','W','NW'][(Math.round(heading*4/Math.PI)+8)%8]:'';
  const where=road?[road.name,dir].filter(Boolean).join(' '):'Road unavailable';
  const speed=road?' · '+Math.round(road.mph)+' mph':'';
  return where+(place?' near '+place:'')+'\nSimulated · '+((road?.ratio??sample.ratio)<=.32?'Jammed':'Heavy')+speed;
}

export function reportedSlowdown(hit,source,metro){
  if(!hit||hit.cong<.42)return null;
  if(hit.src?.startsWith('transtar'))source='TranStar';
  const label=hit.segment||hit.name||'Road unavailable';
  return label+'\n'+source+(metro?' · metro':'')+' · '+(hit.cong>=.68?'Jammed':'Heavy')+' · '+Math.round(hit.cur)+' mph';
}
