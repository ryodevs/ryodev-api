export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const { url } = req.query;
  if (!url) return res.status(400).json({ status: 400, creator: 'RyodevAPI', error: 'Parameter "url" is required' });

  try {
    // fxtwitter: ganti https://twitter.com/... atau https://x.com/... jadi https://api.fxtwitter.com/...
    const apiUrl = `https://api.fxtwitter.com/${url.replace(/^https?:\/\/(www\.)?(twitter\.com|x\.com)\//, '')}`;
    const ac = new AbortController();
    setTimeout(ac.abort, 10000);
    const r = await fetch(apiUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: ac.signal });
    const j = await r.json();

    if (!j.code || j.code !== 200) throw new Error(j.message || 'Failed to fetch tweet');

    const t = j.tweet;
    const media = t.media ?? [];
    const photos = media.filter(m => m.type === 'photo').map(m => m.url);
    const videos = media.filter(m => m.type === 'video' || m.type === 'gif').map(m => ({
      url: m.url,
      preview: m.preview_url || null,
      duration: m.duration_ms ? Math.round(m.duration_ms / 1000) : null
    }));

    return res.status(200).json({
      status: 200,
      creator: 'RyodevAPI',
      result: {
        id: t.id,
        url: t.url,
        text: t.text,
        author: {
          name: t.author.name,
          screen_name: t.author.screen_name,
          url: t.author.url,
          avatar: t.author.avatar_url,
          verified: !!t.author.verification?.verified
        },
        replies: t.replies ?? 0,
        retweets: t.retweets ?? 0,
        likes: t.likes ?? 0,
        created_at: t.created_at,
        photos,
        videos
      }
    });
  } catch (e) {
    return res.status(500).json({ status: 500, creator: 'RyodevAPI', error: e.message });
  }
}
