// Hands over the painted picture of one round, painting it first if need be.
import { painting } from '../lib/paint.js';

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  try {
    const id = String(new URL(req.url, 'http://x').searchParams.get('id') || '');
    const p = /^[\w-]{16}$/.test(id) && await painting(req, id);
    if (!p || p === 'none') return res.status(404).json({ error: 'none' });
    if (p === 'wait') return res.status(503).json({ error: 'wait' });
    res.setHeader('content-type', p.type);
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('cache-control', 'public, max-age=86400, s-maxage=86400, immutable');
    res.end(Buffer.from(p.b, 'base64'));
  } catch (e) { console.error(e); res.status(500).json({ error: 'bad' }) }
}
