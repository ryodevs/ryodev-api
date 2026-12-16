import { allow, fail, ok } from '../../lib/http.js';
import { geminiText } from '../../lib/gemini.js';

const LANG_NAMES = {
  id: 'Indonesian', en: 'English', ja: 'Japanese', ko: 'Korean',
  zh: 'Chinese', ar: 'Arabic', fr: 'French', de: 'German',
  es: 'Spanish', pt: 'Portuguese', ru: 'Russian', it: 'Italian',
  th: 'Thai', vi: 'Vietnamese', ms: 'Malay',
};

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { text, from = 'auto', to } = req.query;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  if (!to) return fail(res, 400, 'Parameter "to" is required (e.g. id, en, ja, ko)');

  const toLang = LANG_NAMES[to] || to;
  const fromLang = LANG_NAMES[from] || from;
  const prompt =
    from === 'auto'
      ? `Translate the following text to ${toLang}. Only return the translated text, nothing else:\n\n${text}`
      : `Translate the following text from ${fromLang} to ${toLang}. Only return the translated text, nothing else:\n\n${text}`;

  try {
    const { text: result } = await geminiText(prompt, { maxOutputTokens: 1000, temperature: 0.1, ms: 25000 });
    return ok(res, result, { from: from === 'auto' ? 'auto' : from, to, original: text });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
