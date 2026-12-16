// Helper HTTP bersama untuk semua handler NoyaAPI.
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

// Set CORS + jawab preflight/OPTIONS + tolak method yang tidak diizinkan.
// Return false kalau request sudah dijawab dan handler harus berhenti.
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

// fetch dengan timeout standar (AbortSignal.timeout ada di Node 18+).
export async function request(url, options = {}, ms = TIMEOUT) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
}

export async function requestJson(url, options = {}, ms = TIMEOUT) {
  const res = await request(url, options, ms);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* bukan JSON */
  }
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.message || `Upstream HTTP ${res.status}`);
  }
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
