// Shared helper untuk semua endpoint NoyaAPI.
export const TIMEOUT = 10000;

export function applyCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

export function ok(res, result, extra = {}) {
  return res.status(200).json({ status: 200, creator: 'NoyaAPI', result, ...extra });
}

export function fail(res, status, error) {
  return res.status(status).json({ status, creator: 'NoyaAPI', error });
}

// Set CORS + jawab preflight + validasi method. Return false kalau sudah dijawab.
export function allow(req, res, methods = ['GET']) {
  applyCors(res);
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return false;
  }
  if (!methods.includes(req.method)) {
    fail(res, 405, 'Method not allowed');
    return false;
  }
  return true;
}

export async function request(url, options = {}, ms = TIMEOUT) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
}

export async function requestJson(url, options = {}, ms = TIMEOUT) {
  const res = await request(url, options, ms);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* bukan JSON */ }
  if (!res.ok) throw new Error(data?.error?.message || data?.message || `Upstream HTTP ${res.status}`);
  if (data === null) throw new Error('Invalid JSON from upstream');
  return data;
}

export async function requestText(url, options = {}, ms = TIMEOUT) {
  const res = await request(url, options, ms);
  if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);
  return res.text();
}

export async function requestBuffer(url, options = {}, ms = TIMEOUT) {
  const res = await request(url, options, ms);
  if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);
  return {
    buffer: Buffer.from(await res.arrayBuffer()),
    contentType: res.headers.get('content-type') || 'application/octet-stream',
  };
}

// Gemini dengan retry model.
const GEMINI_MODELS = [
  'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-001',
  'gemini-flash-latest', 'gemini-2.5-flash-lite',
];

export async function geminiText(prompt, { maxOutputTokens = 1024, temperature = 0.7, ms = 20000 } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Server not configured: missing GEMINI_API_KEY');

  let lastError = 'All models failed';
  for (const model of GEMINI_MODELS) {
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
