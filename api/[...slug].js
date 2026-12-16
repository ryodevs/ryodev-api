import dispatcher from '../src/api/dispatcher.js';

export const config = {
  api: { bodyParser: false },
};

export default async function handler(req, res) {
  // CORS selalu di-set paling awal supaya error apa pun tetap terbaca browser.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    await dispatcher(req, res);
  } catch (e) {
    console.error('[NoyaAPI] unhandled error:', e);
    if (!res.headersSent) {
      return res.status(500).json({ status: 500, creator: 'NoyaAPI', error: e?.message || 'Internal server error' });
    }
  }
}
