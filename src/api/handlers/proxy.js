import { allow, requestBuffer } from '../../lib/http.js';

const UPSTREAM_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'image/webp,image/apng,image/*,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://app.remini.ai/',
  'sec-fetch-dest': 'image',
  'sec-fetch-mode': 'no-cors',
  'sec-fetch-site': 'cross-site',
};

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return res.status(400).json({ status: 400, creator: 'NoyaAPI', error: 'Parameter "url" is required' });
  try {
    const { buffer, contentType } = await requestBuffer(decodeURIComponent(url), { headers: UPSTREAM_HEADERS, redirect: 'follow' }, 20000);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buffer);
  } catch (e) {
    return res.status(500).json({ status: 500, creator: 'NoyaAPI', error: e.message });
  }
}
