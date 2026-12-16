import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');

  try {
    const apiUrl = `https://api.fxtwitter.com/${url.replace(/^https?:\/\/(www\.)?(twitter\.com|x\.com)\//, '')}`;
    const j = await requestJson(apiUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!j.code || j.code !== 200) throw new Error(j.message || 'Failed to fetch tweet');

    const t = j.tweet;
    const media = t.media ?? [];
    return ok(res, {
      id: t.id,
      url: t.url,
      text: t.text,
      author: {
        name: t.author.name,
        screen_name: t.author.screen_name,
        url: t.author.url,
        avatar: t.author.avatar_url,
        verified: !!t.author.verification?.verified,
      },
      replies: t.replies ?? 0,
      retweets: t.retweets ?? 0,
      likes: t.likes ?? 0,
      created_at: t.created_at,
      photos: media.filter((m) => m.type === 'photo').map((m) => m.url),
      videos: media
        .filter((m) => m.type === 'video' || m.type === 'gif')
        .map((m) => ({
          url: m.url,
          preview: m.preview_url || null,
          duration: m.duration_ms ? Math.round(m.duration_ms / 1000) : null,
        })),
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
