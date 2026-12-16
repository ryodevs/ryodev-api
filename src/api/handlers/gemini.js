import { allow, fail, ok } from '../../lib/http.js';
import { geminiText } from '../../lib/gemini.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { text } = req.query;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  try {
    const { text: result, model } = await geminiText(text, { maxOutputTokens: 2048, temperature: 0.7, ms: 30000 });
    return ok(res, result, { model_used: model });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
