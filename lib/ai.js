// Asks Claude through Vercel's AI Gateway. The site signs in with the token Vercel gives each request, so there is no key to keep.
import { createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';

const PER_PERSON_HOUR = 90, PER_DAY = 600; // free play, everyone together: keeps a stranger from running up the bill
export const PAID_HOUR = 200, PAID_DAY = 2000; // paid battles are counted apart, so free players can't use them up

export async function allow(req, what = '', hour = PER_PERSON_HOUR, day = PER_DAY) {
  const c = getCache(), t = new Date().toISOString();
  const ip = createHash('sha256').update(String(req.headers['x-forwarded-for'] || '')).digest('hex').slice(0, 16);
  for (const [k, max, ttl] of [[`gt:ip:${what}${ip}:${t.slice(0, 13)}`, hour, 3600], [`gt:day:${what}${t.slice(0, 10)}`, day, 86400]]) {
    const n = (await c.get(k)) || 0;
    if (n >= max) throw { code: 'limit' };
    await c.set(k, n + 1, { ttl });
  }
}

// Tried in order. Claude needs paid AI Gateway credit; the others are covered by Vercel's free credit and don't train on what players type.
// effort: 'low' matters. Left to think as long as they like, these take 20 to 30 seconds or run out of room before answering; on low, 2 to 5.
const BACKUPS = [{ model: 'meta/muse-glimmer-1.5', effort: 'low', ms: 9000 }, { model: 'mistral/mistral-small', ms: 9000 }, { model: 'mistral/mistral-5-nano', effort: 'low', ms: 12000 }];
export const JUDGE = [{ model: 'anthropic/claude-sonnet-5.5', ms: 16000 }, ...BACKUPS];
export const FOE = [{ model: 'anthropic/claude-haiku-5.5', ms: 12000 }, ...BACKUPS];
export const CHECKER = [{ model: 'anthropic/claude-haiku-5.5', ms: 8000 }, ...BACKUPS];
const blocked = {}; // models this account can't use, skipped for ten minutes

async function askOne(key, prompt, { model, effort }, ms) {
  const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(ms),
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 4000, ...(effort && { reasoning: { effort } }), messages: [{ role: 'user', content: prompt }] })
  });
  if (!r.ok) {
    console.error('gateway', model, r.status, (await r.text()).slice(0, 400));
    if ([401, 402, 403].includes(r.status)) blocked[model] = Date.now() + 600000;
    throw { code: r.status === 429 ? 'limit' : [401, 402, 403].includes(r.status) ? 'ai_off' : 'bad' };
  }
  const t = (await r.json()).choices?.[0]?.message?.content || '';
  try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) } catch { console.error('not json', model, t.slice(0, 300)); throw { code: 'bad' } }
}

export const gatewayKey = req => process.env.AI_GATEWAY_API_KEY || req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;

// check() turns the raw answer into a clean one, or throws, in which case the next model gets a go
export async function ask(req, prompt, models, check = v => v, paid = false) {
  await (paid ? allow(req, 'paid', PAID_HOUR, PAID_DAY) : allow(req));
  return run(req, prompt, models, check);
}
export async function run(req, prompt, models, check = v => v) {
  const key = gatewayKey(req);
  if (!key) throw { code: 'ai_off' };
  const end = Date.now() + 38000; let err = { code: 'ai_off' };
  for (const m of models) {
    const left = end - Date.now();
    if (blocked[m.model] > Date.now() || left < 3000) continue;
    const t = Date.now();
    try { const v = check(await askOne(key, prompt, m, Math.min(left, m.ms))); console.log('answered by', m.model, Date.now() - t, 'ms'); return v }
    catch (e) { console.error('no answer from', m.model, Date.now() - t, 'ms', e?.code || e?.name); err = e?.code && typeof e.code === 'string' ? e : { code: 'bad' } }
  }
  throw err;
}
export const fail = (res, e) => { if (!e?.code) console.error(e); res.status(e?.code === 'limit' ? 429 : 400).json({ error: typeof e?.code === 'string' ? e.code : 'bad' }) };
