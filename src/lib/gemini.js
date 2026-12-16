import { requestJson } from './http.js';

const MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
];

export function geminiKey() {
  return process.env.GEMINI_API_KEY || null;
}

// Coba model berurutan; lanjut ke model berikut kalau kena rate-limit/high demand.
export async function geminiText(prompt, { maxOutputTokens = 1024, temperature = 0.7, ms = 20000 } = {}) {
  const apiKey = geminiKey();
  if (!apiKey) throw new Error('Server not configured: missing GEMINI_API_KEY');

  let lastError = 'All models failed';
  for (const model of MODELS) {
    try {
      const data = await requestJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens, temperature },
          }),
        },
        ms
      );
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (text.trim()) return { text: text.trim(), model };
      lastError = 'Empty response from Gemini';
    } catch (e) {
      lastError = e.message;
      if (!/high demand|not found|quota|429|503/i.test(lastError)) break;
    }
  }
  throw new Error(lastError);
}
