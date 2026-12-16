import { allow, fail, ok, requestBuffer } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const text = req.query.text;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  try {
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(text)}`;
    const { buffer } = await requestBuffer(qrUrl, {}, 20000);
    return ok(res, `data:image/png;base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
