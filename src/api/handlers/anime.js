import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const q = req.query.q;
  if (!q) return fail(res, 400, 'Parameter "q" is required');
  try {
    const data = await requestJson(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(q)}&limit=1`);
    const char = data?.data?.[0];
    if (!char) return fail(res, 404, 'Character not found');
    return ok(res, {
      name: char.name,
      nicknames: char.nicknames || [],
      description: (char.about || '').slice(0, 300) || '-',
      anime: char.anime?.[0]?.anime?.title || '-',
      image: char.images?.jpg?.image_url || null,
      url: char.url,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
