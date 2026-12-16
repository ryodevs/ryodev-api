import { allow, fail, ok, requestText } from '../../lib/http.js';
import { geminiText, geminiKey } from '../../lib/gemini.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  if (!geminiKey()) return fail(res, 500, 'Server not configured');

  try {
    const html = await requestText(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    const text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 8000);

    if (!text || text.length < 100) throw new Error('Tidak bisa mengambil konten dari URL tersebut');

    const prompt = `Ringkas artikel berikut dalam maksimal 5 kalimat poin-poin penting. Bahasa Indonesia yang santai seperti chat WhatsApp:\n\n${text}`;
    const { text: result } = await geminiText(prompt, { maxOutputTokens: 300, temperature: 0.5, ms: 25000 });
    return ok(res, result, { url });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
