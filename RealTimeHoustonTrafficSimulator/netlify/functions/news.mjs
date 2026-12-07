/* Free local headlines. Google News RSS often returns nothing to cloud IPs, so Houston
   pulls the local stations' own RSS feeds in parallel and merges them newest-first. */
const HOUSTON_FEEDS = [
  ['KHOU 11', 'https://www.khou.com/feeds/syndication/rss/news/local'],
  ['KPRC 2', 'https://www.click2houston.com/arc/outboundfeeds/rss/category/news/local/?outputType=xml'],
  ['ABC13', 'https://abc13.com/feed/'],
  ['FOX 26', 'https://www.fox26houston.com/rss/category/local-news'],
  ['Houston Public Media', 'https://www.houstonpublicmedia.org/feed/'],
];

function decodeXml(value = '') {
  return String(value).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#8217;/g, '\u2019').replace(/&#8216;/g, '\u2018').replace(/&#822[01];/g, '"').replace(/&#8211;/g, '\u2013').replace(/&#8212;/g, '\u2014').replace(/<[^>]+>/g, '');
}

function tag(item, name) {
  return decodeXml(item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'))?.[1] || '').trim();
}

function parseFeed(xml, source, max = 8) {
  return [...String(xml).matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)].slice(0, max).map((match) => {
    const item = match[1];
    return { title: tag(item, 'title'), url: tag(item, 'link'), domain: source || tag(item, 'source'), published: tag(item, 'pubDate') };
  }).filter((item) => item.title && /^https?:\/\//.test(item.url));
}

async function getText(url, ms = 6000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (TrafficSimulator news)', accept: 'application/rss+xml, application/xml, text/xml' } });
    if (!r.ok) throw new Error(`upstream_${r.status}`);
    return await r.text();
  } finally { clearTimeout(timer); }
}

export async function fetchNews(city = 'Houston') {
  const feeds = /houston/i.test(city) ? HOUSTON_FEEDS.slice() : [];
  const g = new URL('https://news.google.com/rss/search');
  g.searchParams.set('q', `${city} local news when:1d`);
  g.searchParams.set('hl', 'en-US'); g.searchParams.set('gl', 'US'); g.searchParams.set('ceid', 'US:en');
  feeds.push(['', g.toString()]);
  const res = await Promise.allSettled(feeds.map(([src, url]) => getText(url).then((x) => parseFeed(x, src))));
  /* round-robin across stations so one outlet doesn't fill the list, then newest first */
  const lists = res.filter((r) => r.status === 'fulfilled').map((r) => r.value).filter((l) => l.length);
  const seen = new Set(), out = [];
  for (let i = 0; out.length < 12 && lists.some((l) => l[i]); i++) {
    for (const l of lists) {
      const a = l[i]; if (!a) continue;
      const k = a.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').slice(0, 60);
      if (seen.has(k)) continue; seen.add(k); out.push(a);
    }
  }
  out.sort((a, b) => (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0));
  return out.slice(0, 10);
}

export async function handler(event) {
  const city = String(event.queryStringParameters?.city || 'Houston').slice(0, 80);
  try {
    const articles = await fetchNews(city);
    if (!articles.length) throw new Error('no_articles');
    return { statusCode: 200, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' }, body: JSON.stringify({ articles }) };
  } catch (error) {
    return { statusCode: 502, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: 'news_unavailable', detail: String(error?.message || error) }) };
  }
}
