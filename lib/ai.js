// Asks Claude through Vercel's AI Gateway. The site signs in with the token Vercel gives each request, so there is no key to keep.
import { createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';

const PER_PERSON_HOUR = 90, PER_DAY = 600; // keeps a stranger from running up the bill

export async function allow(req) {
  const c = getCache(), t = new Date().toISOString();
  const ip = createHash('sha256').update(String(req.headers['x-forwarded-for'] || '')).digest('hex').slice(0, 16);
  for (const [k, max, ttl] of [[`gt:ip:${ip}:${t.slice(0, 13)}`, PER_PERSON_HOUR, 3600], [`gt:day:${t.slice(0, 10)}`, PER_DAY, 86400]]) {
    const n = (await c.get(k)) || 0;
    if (n >= max) throw { code: 'limit' };
    await c.set(k, n + 1, { ttl });
  }
}

export async function ask(req, prompt, model) {
  await allow(req);
  const key = process.env.AI_GATEWAY_API_KEY || req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
  if (!key) throw { code: 'ai_off' };
  const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(35000),
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 3000, messages: [{ role: 'user', content: prompt }] })
  });
  if (!r.ok) {
    console.error('gateway', r.status, (await r.text()).slice(0, 500));
    throw { code: r.status === 429 ? 'limit' : r.status < 404 && r.status > 400 ? 'ai_off' : 'bad' };
  }
  const t = (await r.json()).choices?.[0]?.message?.content || '';
  try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) } catch { console.error('not json', t.slice(0, 300)); throw { code: 'bad' } }
}
export const JUDGE = 'anthropic/claude-sonnet-5.5', FOE = 'anthropic/claude-haiku-5.5';
export const fail = (res, e) => { if (!e?.code) console.error(e); res.status(e?.code === 'limit' ? 429 : 400).json({ error: typeof e?.code === 'string' ? e.code : 'bad' }) };
