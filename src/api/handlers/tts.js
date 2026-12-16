import { allow, fail, ok, requestBuffer } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { text, lang = 'id' } = req.query;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  try {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=${lang}&client=tw-ob`;
    const { buffer } = await requestBuffer(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 15000);
    return ok(res, `data:audio/mpeg;base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
