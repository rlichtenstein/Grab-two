// Runs the whole site on this computer with stand-ins for Stripe, the AI and email, so nothing costs money and nobody is written to.
//   npm install, then:  DATABASE_URL=... node tools/dev.mjs      (use the "test" branch in Neon, never the live one)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHmac, randomBytes } from 'node:crypto';
import { extname } from 'node:path';

const PORT = +process.env.PORT || 8734, root = new URL('..', import.meta.url);
Object.assign(process.env, { GT_LOCAL_TEST: '1', AI_GATEWAY_API_KEY: 'stand-in', STRIPE_SECRET_KEY: 'stand-in', STRIPE_WEBHOOK_SECRET: 'stand-in', RESEND_API_KEY: 'stand-in', MAIL_FROM: 'Grab Two <game@example.com>' });
export const fake = { sessions: {}, mail: [], judged: 0, painted: 0, judgeDown: false, webhooks: true };

const reply = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'content-type': 'application/json' } });
const real = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.host === 'ai-gateway.vercel.sh') {
    const q = JSON.parse(o.body), say = t => reply({ choices: [{ message: { content: JSON.stringify(t) } }] });
    if (q.modalities) { fake.painted++; return reply({ choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' } }] } }] }) }
    if (q.messages[0].content.startsWith('You keep')) return say({ bad: q.messages[0].content.includes('NASTY') ? [{ n: 1, why: 'bullying' }] : [] });
    if (q.messages[0].content.startsWith('You are playing')) return say({ items: [1, 2], attack: 'I throw both of them at you!' });
    await new Promise(r => setTimeout(r, 200));
    if (fake.judgeDown) return reply({}, 500);
    fake.judged++;
    const f = { creative: 7, deadly: 6, why: 'Neat.' };
    return say({ f1: f, f2: { ...f, deadly: 3 }, battle: '[1] squashes [2].' });
  }
  if (u.host === 'api.resend.com') { fake.mail.push(JSON.parse(o.body)); console.log('email:', fake.mail.at(-1).subject); return reply({ id: 'x' }) }
  if (u.host === 'api.stripe.com') {
    if (o.method !== 'POST') { const s = fake.sessions[u.pathname.split('/').pop()]; return s ? reply(s) : reply({ error: { type: 'invalid_request_error', message: 'No such checkout session' } }, 404) }
    const f = new URLSearchParams(o.body), id = 'cs_test_' + randomBytes(12).toString('hex');
    fake.sessions[id] = { id, object: 'checkout.session', livemode: false, payment_status: 'unpaid', client_reference_id: f.get('client_reference_id'), amount_total: +f.get('line_items[0][price_data][unit_amount]'), currency: 'usd', sent: Object.fromEntries(f),
      metadata: { app: f.get('metadata[app]'), battles: f.get('metadata[battles]') }, success_url: f.get('success_url'), cancel_url: f.get('cancel_url'), url: `http://localhost:${PORT}/fake-stripe?id=${id}` };
    return reply(fake.sessions[id]);
  }
  return real(url, o);
};
export async function hook(type, object, secret = 'stand-in') {
  const body = JSON.stringify({ type, data: { object } }), t = Math.floor(Date.now() / 1000);
  return real(`http://localhost:${PORT}/api/stripe`, { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${createHmac('sha256', secret).update(t + '.' + body).digest('hex')}` } });
}
export async function pay(id, email) {
  const s = fake.sessions[id];
  Object.assign(s, { payment_status: 'paid', payment_intent: 'pi_' + id.slice(8), customer_details: { email } });
  if (fake.webhooks) await hook('checkout.session.completed', s);
  return s.success_url.replace('{CHECKOUT_SESSION_ID}', id);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
export const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost'), parts = []; for await (const c of req) parts.push(c); const raw = Buffer.concat(parts);
  try {
    if (u.pathname === '/fake-stripe') {
      const s = fake.sessions[u.searchParams.get('id')], email = u.searchParams.get('email');
      if (email) { res.writeHead(303, { location: await pay(s.id, email) }); return res.end() }
      res.writeHead(200, { 'content-type': TYPES['.html'] });
      return res.end(`<h1>Stand-in for Stripe</h1><p>${s.metadata.battles} battles, $${s.amount_total / 100}. No money moves.</p><form><input type="hidden" name="id" value="${s.id}"><input name="email" type="email" value="buyer@example.com"><button>Pay</button></form><a href="${s.cancel_url}">Back</a>`);
    }
    if (/^\/api\/\w+$/.test(u.pathname)) {
      const m = await import(new URL(`.${u.pathname}.js`, root));
      if (m[req.method]) {
        const r = await m[req.method](new Request(u, { method: req.method, headers: req.headers, body: raw }));
        res.writeHead(r.status); return res.end(await r.text());
      }
      req.headers['x-forwarded-for'] ||= '127.0.0.1';
      req.body = raw.length ? JSON.parse(raw) : undefined;
      res.status = n => (res.statusCode = n, res);
      res.json = j => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(j)) };
      return await m.default(req, res);
    }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    if (!/^\/[\w.-]+$/.test(f)) throw 0;
    const data = await readFile(new URL('./public' + f, root));
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', etag: '"dev"' }); res.end(data);
  } catch (e) { if (e?.code !== 'ENOENT' && e) console.error(e); if (!res.headersSent) res.writeHead(404); res.end() }
});
if (!process.env.DATABASE_URL) console.log('No DATABASE_URL: running without the paywall.');
await new Promise(r => server.listen(PORT, r));
console.log(`http://localhost:${PORT}`);
