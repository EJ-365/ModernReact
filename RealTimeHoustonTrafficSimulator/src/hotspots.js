export function trafficSummary(stats) {
  if (stats?.hot) return stats.hot;
  return Number.isFinite(stats?.congPct) ? 'No heavy traffic reported' : 'Waiting for traffic data';
}
