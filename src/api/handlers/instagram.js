import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const j = await requestJson(`https://api.qewertyy.dev/instagram?url=${encodeURIComponent(url)}`);
    if (j.status && j.data) return ok(res, j.data);
    throw new Error(j.message || 'Failed to fetch Instagram');
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
