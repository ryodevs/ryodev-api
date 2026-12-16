export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const { text, lang = 'id' } = req.query;
  if (!text) return res.status(400).json({ status: 400, creator: 'RyodevAPI', error: 'Parameter "text" is required' });
  try {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=${lang}&client=tw-ob`;
    const ac = new AbortController();
    setTimeout(ac.abort, 10000);
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: ac.signal });
    const buf = Buffer.from(await r.arrayBuffer());
    const b64 = buf.toString('base64');
    return res.status(200).json({ status: 200, creator: 'RyodevAPI', result: `data:audio/mpeg;base64,${b64}` });
  } catch (e) {
    return res.status(500).json({ status: 500, creator: 'RyodevAPI', error: e.message });
  }
}
