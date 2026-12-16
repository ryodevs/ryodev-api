import dispatcher from '../src/api/dispatcher.js';

export const config = {
  api: { bodyParser: false }
};

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  
  // Route to handler based on slug (first segment)
  const slug = req.query.slug;
  const name = Array.isArray(slug) ? slug[0] : slug;
  
  return dispatcher(req, res);
}
