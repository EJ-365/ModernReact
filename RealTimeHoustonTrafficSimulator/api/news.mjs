import { fetchNews } from '../netlify/functions/news.mjs';

export default async function handler(req, res) {
  const city = String(req.query?.city || 'Houston').slice(0, 80);
  try {
    const articles = await fetchNews(city);
    if (!articles.length) throw new Error('no_articles');
    res.setHeader('cache-control', 'public, max-age=300');
    res.status(200).json({ articles });
  } catch (error) {
    res.status(502).json({ error: 'news_unavailable', detail: String(error?.message || error) });
  }
}
