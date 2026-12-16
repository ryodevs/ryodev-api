import { allow, fail, ok, requestBuffer } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { top = ' ', bottom = ' ', template = 'drake' } = req.query;
  try {
    const url = `https://api.imgflip.com/get_memes/${encodeURIComponent(template)}/${encodeURIComponent(top || ' ')}/${encodeURIComponent(bottom || ' ')}.png`;
    const { buffer } = await requestBuffer(url, {}, 20000);
    return ok(res, `data:image/png;base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
