import { allow, fail, ok, requestBuffer } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { prompt, width = '512', height = '512' } = req.query;
  if (!prompt) return fail(res, 400, 'Parameter "prompt" is required');
  try {
    const url = `https://image.pollinations.ai/p/${encodeURIComponent(prompt)}?width=${width}&height=${height}&nologo=true`;
    const { buffer, contentType } = await requestBuffer(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 30000);
    return ok(res, `data:${contentType};base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
