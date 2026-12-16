import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { q = 'indonesia', limit = '10' } = req.query;
  try {
    // provider 1: berita indonesia
    try {
      const j = await requestJson('https://api-berita-indonesia.vercel.app/antara/terbaru', {}, 8000);
      if (j.data?.posts) {
        const filtered = j.data.posts
          .filter((p) => p.title?.toLowerCase().includes(q.toLowerCase()))
          .slice(0, Number(limit));
        return ok(res, filtered.length ? filtered : j.data.posts.slice(0, Number(limit)));
      }
    } catch {
      /* lanjut fallback */
    }

    // provider 2: hacker news
    const j = await requestJson(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&hitsPerPage=${limit}`,
      {},
      8000
    );
    return ok(
      res,
      j.hits.map((h) => ({ title: h.title, url: h.url, points: h.points, author: h.author }))
    );
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
