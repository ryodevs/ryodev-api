import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');

  try {
    const id = url.match(/(?:v=|youtu\.be\/|shorts\/)([^&?/]+)/)?.[1] || url;
    let oembed = null;
    try {
      oembed = await requestJson(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`,
        {},
        8000
      );
    } catch {
      /* oembed opsional */
    }

    let j = null;
    try {
      j = await requestJson(`https://api.qewertyy.dev/youtube?url=${encodeURIComponent(url)}`, {}, 15000);
    } catch {
      /* lanjut oembed */
    }

    if (j && j.data) return ok(res, j.data);
    if (oembed) {
      return ok(res, {
        title: oembed.title,
        author: oembed.author_name,
        thumbnail: oembed.thumbnail_url,
        url: `https://www.youtube.com/watch?v=${id}`,
      });
    }
    throw new Error('Failed to fetch YouTube');
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
