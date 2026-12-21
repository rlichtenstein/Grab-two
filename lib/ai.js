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

// Tried in order. Claude needs paid AI Gateway credit; the others are covered by Vercel's free credit and don't train on what players type.
export const JUDGE = ['anthropic/claude-sonnet-5.5', 'meta/muse-glimmer-1.5', 'mistral/mistral-5-nano'];
export const FOE = ['anthropic/claude-haiku-5.5', 'meta/muse-glimmer-1.5', 'mistral/mistral-5-nano'];
const blocked = {}; // models this account can't use, skipped for ten minutes

async function askOne(key, prompt, model, ms) {
  const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(ms),
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 3000, messages: [{ role: 'user', content: prompt }] })
  });
  if (!r.ok) {
    console.error('gateway', model, r.status, (await r.text()).slice(0, 400));
    if ([401, 402, 403].includes(r.status)) blocked[model] = Date.now() + 600000;
    throw { code: r.status === 429 ? 'limit' : [401, 402, 403].includes(r.status) ? 'ai_off' : 'bad' };
  }
  const t = (await r.json()).choices?.[0]?.message?.content || '';
  try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) } catch { console.error('not json', model, t.slice(0, 300)); throw { code: 'bad' } }
}

// check() turns the raw answer into a clean one, or throws, in which case the next model gets a go
export async function ask(req, prompt, models, check = v => v) {
  await allow(req);
  const key = process.env.AI_GATEWAY_API_KEY || req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
  if (!key) throw { code: 'ai_off' };
  const end = Date.now() + 38000; let err = { code: 'ai_off' };
  for (const m of models) {
    const left = end - Date.now();
    if (blocked[m] > Date.now() || left < 3000) continue;
    try { const v = check(await askOne(key, prompt, m, Math.min(left, 18000))); console.log('answered by', m); return v } catch (e) { err = e?.code && typeof e.code === 'string' ? e : { code: 'bad' } }
  }
  throw err;
}
export const fail = (res, e) => { if (!e?.code) console.error(e); res.status(e?.code === 'limit' ? 429 : 400).json({ error: typeof e?.code === 'string' ? e.code : 'bad' }) };
