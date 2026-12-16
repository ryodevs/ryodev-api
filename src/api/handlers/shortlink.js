import { allow, fail, ok, requestJson, requestText } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');

  // provider 1: is.gd
  try {
    const j = await requestJson(`https://is.gd/create.php?format=json&url=${encodeURIComponent(url)}`, {}, 8000);
    if (j.shorturl) return ok(res, { original: url, short: j.shorturl });
  } catch {
    /* lanjut fallback */
  }

  // provider 2: tinyurl
  try {
    const t = await requestText(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`, {}, 8000);
    if (t.startsWith('http')) return ok(res, { original: url, short: t });
  } catch {
    /* lanjut fallback */
  }

  // provider 3: ulvis
  try {
    const u = await requestJson(`https://ulvis.net/api/v1/short?url=${encodeURIComponent(url)}`, {}, 8000);
    if (u?.data?.url) return ok(res, { original: url, short: u.data.url });
  } catch {
    /* lanjut fallback */
  }

  return fail(res, 502, 'All shortlink providers failed');
}
