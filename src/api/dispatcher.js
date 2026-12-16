// ponytail: load handler per route (bukan static import semua). Dulu satu module
// yang gagal load (mis. font/brat) bikin SEMUA endpoint 500 tanpa CORS → "Failed to fetch".
// Pakai factory function agar Vercel file-tracing tetap bisa ikutkan file handler.
const HANDLERS = {
  'ai-image': () => import('./handlers/ai-image.js'),
  anime: () => import('./handlers/anime.js'),
  brat: () => import('./handlers/brat.js'),
  facebook: () => import('./handlers/facebook.js'),
  gemini: () => import('./handlers/gemini.js'),
  hadith: () => import('./handlers/hadith.js'),
  instagram: () => import('./handlers/instagram.js'),
  meme: () => import('./handlers/meme.js'),
  news: () => import('./handlers/news.js'),
  proxy: () => import('./handlers/proxy.js'),
  qr: () => import('./handlers/qr.js'),
  quran: () => import('./handlers/quran.js'),
  remini: () => import('./handlers/remini.js'),
  shortlink: () => import('./handlers/shortlink.js'),
  spotify: () => import('./handlers/spotify.js'),
  summarize: () => import('./handlers/summarize.js'),
  tiktok: () => import('./handlers/tiktok.js'),
  translator: () => import('./handlers/translator.js'),
  tts: () => import('./handlers/tts.js'),
  twitter: () => import('./handlers/twitter.js'),
  upload: () => import('./handlers/upload.js'),
  weather: () => import('./handlers/weather.js'),
  youtube: () => import('./handlers/youtube.js'),
};

export default async function handler(req, res) {
  const raw = req.query.slug;
  const name = Array.isArray(raw) ? raw[0] : raw;
  const load = HANDLERS[name];
  if (!load) {
    return res.status(404).json({ status: 404, creator: 'RyodevAPI', error: 'Endpoint not found' });
  }
  const { default: fn } = await load();
  return fn(req, res);
}
