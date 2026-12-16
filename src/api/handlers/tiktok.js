import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');

  try {
    const j = await requestJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (j.code !== 0 || !j.data) throw new Error(j.msg || 'Failed to fetch TikTok');
    return ok(res, {
      title: j.data.title,
      author: j.data.author?.nickname || j.data.author,
      music: j.data.music_info?.title || null,
      cover: j.data.cover,
      play: j.data.play,
      hdplay: j.data.hdplay || j.data.play,
      wmplay: j.data.wmplay,
      music_url: j.data.music,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
