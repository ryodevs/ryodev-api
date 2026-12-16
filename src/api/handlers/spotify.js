export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const { url } = req.query;
  if (!url) return res.status(400).json({ status: 400, creator: 'RyodevAPI', error: 'Parameter "url" is required' });

  try {
    // Spotify oEmbed endpoint (public, no API key required)
    const embedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const r = await fetch(embedUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const j = await r.json();

    if (!j.title && !j.type) throw new Error('Invalid Spotify URL or oEmbed failed');

    return res.status(200).json({
      status: 200,
      creator: 'RyodevAPI',
      result: {
        id: url.split('/').pop().split('?')[0],
        url,
        type: j.type || null,
        title: j.title || 'Unknown',
        provider_name: j.provider_name || null,
        provider_url: j.provider_url || null,
        thumbnail_url: j.thumbnail_url || null,
        thumbnail_width: j.thumbnail_width || null,
        thumbnail_height: j.thumbnail_height || null,
        width: j.width || null,
        height: j.height || null,
        html: j.html || null
      }
    });
  } catch (e) {
    return res.status(500).json({ status: 500, creator: 'RyodevAPI', error: e.message });
  }
}
