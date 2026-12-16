import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');

  try {
    // Spotify oEmbed endpoint (public, no API key required)
    const j = await requestJson(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (!j.title && !j.type) throw new Error('Invalid Spotify URL or oEmbed failed');

    return ok(res, {
      id: url.split('/').pop().split('?')[0],
      url,
      type: j.type || null,
      title: j.title || 'Unknown',
      provider_name: j.provider_name || null,
      provider_url: j.provider_url || null,
      thumbnail_url: j.thumbnail_url || null,
      thumbnail_width: j.thumbnail_width || null,
      thumbnail_height: j.thumbnail_height || null,
      width: j.width || null,
      height: j.height || null,
      html: j.html || null,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
