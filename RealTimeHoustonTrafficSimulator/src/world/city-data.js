// Both the desktop server and Netlify serve the same JSON city packs.
// Share concurrent reads but release parsed geometry after scene construction.
const pending = new Map();
export function loadCityData(id, request = fetch) {
  if (pending.has(id)) return pending.get(id);
  const url = '/data/world/' + encodeURIComponent(id) + '.json?r=2';
  async function read(cache) {
    const res = await request(url, {cache, signal: AbortSignal.timeout(20000)});
    if (!res.ok) throw new Error('city data ' + res.status);
    const pack = await res.json();
    if (pack?.id !== id || !Array.isArray(pack.roads) || !pack.roads.length)
      throw new Error('invalid city map');
    return pack;
  }
  const task = read('force-cache').catch(() => read('reload')).finally(() => pending.delete(id));
  pending.set(id, task);
  return task;
}
