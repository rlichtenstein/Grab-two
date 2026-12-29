// Tests the paywall end to end on the "test" database.   DATABASE_URL=... node --test tools/paywall.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomBytes, randomUUID, sign, X509Certificate, createPrivateKey } from 'node:crypto';
process.env.PORT = '8735';
const { fake, pay, hook, server } = await import('./dev.mjs');
const { sql } = await import('../lib/purse.js');
const { receipt } = await import('../lib/apple.js');
after(() => server.close());

let nets = 0;
function device(kind = 'web', ip = `test-${randomUUID()}-${nets++}`) {
  const headers = { 'content-type': 'application/json', 'x-forwarded-for': ip, 'x-wallet': `${kind}-${randomBytes(32).toString('base64url')}` };
  const post = (u, b) => fetch(`http://localhost:8735/api/${u}`, { method: 'POST', headers, body: JSON.stringify(b) }).then(r => r.json());
  return { post, headers, shop: (a, x) => post('shop', { a, ...x }), left: () => post('shop', { a: 'open' }).then(j => j.left),
    judge: n => post('ai', { k: 'judge', n, o: [0, 1], q: { room: 'kitchen', spells: [0], f: [0, 1].map(() => ({ picks: ['kitchen.0', 'kitchen.1'], bag: ['kitchen.0', 'kitchen.1'], past: [], text: 'Splat' })) } }) };
}
const buy = async (d, pack, email) => { const { url } = await d.shop('buy', { pack }), id = new URL(url).searchParams.get('id'); await pay(id, email); return id };
const mailTo = () => `t-${randomUUID()}@example.com`;

test('free battles: five, one a round, never two for the same round', async () => {
  const d = device();
  assert.equal(await d.left(), 5);
  const a = await d.judge('round-aaaa'), b = await d.judge('round-aaaa');
  assert.ok(a.battle); assert.deepEqual(a, b);
  assert.equal(await d.left(), 4);
  fake.judgeDown = true; const bad = await d.judge('round-bbbb'); fake.judgeDown = false;
  assert.ok(bad.error); assert.equal(await d.left(), 4, 'no answer, no charge');
});

test('asking eight at once with five left gets five', async () => {
  const d = device(), r = await Promise.all(Array.from({ length: 8 }, () => d.judge()));
  assert.equal(r.filter(x => x.battle).length, 5);
  assert.equal(r.filter(x => x.error === 'broke').length, 3);
  assert.equal(await d.left(), 0);
  assert.equal((await d.post('ai', { k: 'cpu', q: { level: 1, room: 'kitchen', items: ['kitchen.0', 'kitchen.1'], bag: [], spells: [0], past: [] } })).error, 'broke');
});

test('no wallet, or a made-up one, gets no judge for free', async () => {
  const d = device(); d.headers['x-wallet'] = 'nonsense';
  assert.equal((await d.judge()).error, 'broke');
});

test('one network cannot collect free battles for ever', async () => {
  const ip = randomUUID(), got = [];
  for (let i = 0; i < 12; i++) got.push((await device('web', ip).judge()).error || 'ok');
  assert.deepEqual(got, [...Array(10).fill('ok'), 'broke', 'broke']);
});

test('a pack is added once, and a refund takes it back', async () => {
  const d = device(), id = await buy(d, 25, mailTo());
  assert.equal(await d.left(), 30);
  assert.deepEqual(await d.shop('paid', { id }), { added: 25, left: 30 });
  await hook('checkout.session.completed', fake.sessions[id]);
  assert.equal(await d.left(), 30);
  await d.judge();
  const pi = fake.sessions[id].payment_intent;
  await hook('charge.refunded', { payment_intent: pi, refunded: false });
  assert.equal(await d.left(), 29, 'a partial refund changes nothing');
  for (let i = 0; i < 2; i++) await hook('charge.refunded', { payment_intent: pi, refunded: true });
  assert.equal(await d.left(), 4);
});

test('Stripe is asked to be the seller, with nothing it refuses in that mode', async () => {
  const d = device(), { url } = await d.shop('buy', { pack: 25 }), { sent } = fake.sessions[new URL(url).searchParams.get('id')];
  assert.equal(sent['managed_payments[enabled]'], 'true');
  assert.equal(sent['line_items[0][price_data][product_data][tax_code]'], 'txcd_10201003');
  assert.equal(sent['line_items[0][price_data][tax_behavior]'], 'exclusive');
  for (const k of Object.keys(sent)) assert.doesNotMatch(k, /^(custom_text|automatic_tax|adaptive_pricing|payment_method|excluded_payment|invoice_creation|shipping|tax_id)/);
});

test('coming back from Stripe works even if its report never arrives', async () => {
  const d = device(), { url } = await d.shop('buy', { pack: 100, room: 'BCDF' }), id = new URL(url).searchParams.get('id');
  assert.match(fake.sessions[id].success_url, /\/\?room=BCDF&paid=/);
  assert.equal((await d.shop('paid', { id })).added, 0, 'not paid yet');
  fake.webhooks = false; await pay(id, mailTo()); fake.webhooks = true;
  assert.deepEqual(await d.shop('paid', { id }), { added: 100, left: 105 });
});

test('forged or foreign Stripe reports add nothing', async () => {
  const d = device(), { url } = await d.shop('buy', { pack: 25 }), s = { ...fake.sessions[new URL(url).searchParams.get('id')], payment_status: 'paid', payment_intent: 'pi_' + randomUUID() };
  assert.equal((await hook('checkout.session.completed', s, 'wrong secret')).status, 400);
  assert.equal((await hook('checkout.session.completed', { ...s, metadata: { app: 'something-else', battles: '25' } })).status, 200);
  assert.equal((await hook('checkout.session.completed', { ...s, metadata: { app: 'grab-two', battles: '9999' } })).status, 200);
  assert.equal(await d.left(), 5);
  assert.ok((await d.shop('buy', { pack: 'toString' })).error);
});

test('an emailed code moves paid battles to another browser', async () => {
  const a = device(), b = device(), email = mailTo();
  await buy(a, 25, email); await buy(a, 100, email.toUpperCase());
  const before = fake.mail.length;
  await b.shop('code', { email: mailTo() });
  assert.equal(fake.mail.length, before, 'nothing is sent to someone who never bought');
  await b.shop('code', { email }); await b.shop('code', { email });
  assert.equal(fake.mail.length, before + 1, 'at most one a minute');
  const code = /\d{6}/.exec(fake.mail.at(-1).text)[0], wrong = code === '000000' ? '000001' : '000000';
  assert.equal((await b.shop('move', { email, code: wrong })).error, 'code');
  assert.deepEqual(await b.shop('move', { email, code }), { moved: 125, left: 130 });
  assert.equal(await a.left(), 5);
  assert.equal((await b.shop('move', { email, code })).error, 'code', 'a code works once');
  await sql`update codes set sent = now() - interval '2 minutes' where email = ${email}`;
  await a.shop('code', { email });
  for (let i = 0; i < 5; i++) await a.shop('move', { email, code: 'x' });
  assert.equal((await a.shop('move', { email, code: /\d{6}/.exec(fake.mail.at(-1).text)[0] })).error, 'code', 'five guesses at most');
});

test('two devices: the one who made the challenge pays, the friend plays free', async () => {
  const h = device(), g = device(), plan = [0, 1, 2].map(i => ({ room: 'kitchen', items: ['kitchen.0', 'kitchen.1', 'kitchen.2'], spell: i }));
  const a = await h.post('room', { a: 'new', name: 'Ann', plan, secs: 60 }), b = await g.post('room', { a: 'join', code: a.code, name: 'Bo' });
  assert.ok(!JSON.stringify([a, b]).match(/[0-9a-f]{64}/), 'the wallet is never shown');
  const doc = { name: 'x', g: 1, rev: 1, rounds: [{ in: 1, t1: 1, t2: 1, picks: ['kitchen.0', 'kitchen.1'], text: 'Splat' }] };
  await h.post('room', { a: 'sync', ...a, g: 1, doc });
  const v = await g.post('room', { a: 'judge', ...b, g: 1, r: 0, doc }); // the friend's phone asks, the host still pays
  assert.ok(v.res[0].story);
  await h.post('room', { a: 'judge', ...a, g: 1, r: 0, doc });
  assert.equal(await h.left(), 4); assert.equal(await g.left(), 5);
  await sql`update wallets set free = 0 where id = (select wallet from uses order by id desc limit 1)`;
  assert.equal(await h.left(), 0);
  const doc2 = { ...doc, rev: 2, rounds: [doc.rounds[0], doc.rounds[0]] };
  await g.post('room', { a: 'sync', ...b, g: 1, doc: doc2 });
  assert.equal((await h.post('room', { a: 'judge', ...a, g: 1, r: 1, doc: doc2 })).error, 'broke');
  await buy(h, 25, mailTo());
  assert.ok((await h.post('room', { a: 'judge', ...a, g: 1, r: 1, doc: doc2 })).res[1].story, 'buying in the middle of a fight works');
  assert.equal(await h.left(), 24);
});

test('a judge that crashed gives its battle back', async () => {
  const d = device(); await d.judge();
  const [{ wallet }] = await sql`select wallet from uses order by id desc limit 1`;
  await sql`select * from gt_take(${wallet})`; assert.equal(await d.left(), 3);
  await sql`update uses set at = now() - interval '3 minutes' where wallet = ${wallet} and not spent`;
  assert.equal(await d.left(), 4);
});

test('Apple receipts: only real ones count', async () => {
  const dir = mkdtempSync(tmpdir() + '/gt-'), ssl = (...a) => execFileSync('openssl', a, { cwd: dir, stdio: 'pipe' });
  const make = (n, by, ext) => { writeFileSync(`${dir}/${n}.cnf`, `[req]\ndistinguished_name=d\n[d]\n[x]\n${ext}\n`);
    ssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', n + '.key');
    ssl('req', '-new', '-key', n + '.key', '-subj', '/CN=' + n, '-out', n + '.csr', '-config', n + '.cnf');
    ssl('x509', '-req', '-in', n + '.csr', ...(by ? ['-CA', by + '.pem', '-CAkey', by + '.key', '-set_serial', '7'] : ['-signkey', n + '.key']), '-days', '9', '-extfile', n + '.cnf', '-extensions', 'x', '-out', n + '.pem') };
  make('root', '', 'basicConstraints=critical,CA:true'); make('mid', 'root', 'basicConstraints=critical,CA:true\n1.2.840.113635.100.6.2.1=ASN1:NULL'); make('leaf', 'mid', '1.2.840.113635.100.6.11.1=ASN1:NULL'); make('plain', 'mid', 'basicConstraints=CA:false');
  const cert = n => new X509Certificate(readFileSync(`${dir}/${n}.pem`)), root = cert('root').fingerprint256;
  const seal = (p, chain = ['leaf', 'mid', 'root'], key = chain[0]) => { const e = x => Buffer.from(JSON.stringify(x)).toString('base64url'), body = e({ alg: 'ES256', x5c: chain.map(n => cert(n).raw.toString('base64')) }) + '.' + e(p);
    return body + '.' + sign('sha256', Buffer.from(body), { key: createPrivateKey(readFileSync(`${dir}/${key}.key`)), dsaEncoding: 'ieee-p1363' }).toString('base64url') };
  const t = { bundleId: 'com.rlichtenstein.grabtwo', productId: 'com.rlichtenstein.grabtwo.battles100', transactionId: '42', quantity: 1, environment: 'Production', signedDate: Date.now() + 1000, price: 6990, currency: 'USD' };
  const later = new Date(Date.now() + 2000);
  assert.deepEqual(receipt(seal(t), root, later), { id: 'apple:42', battles: 100, refunded: false, test: false, cents: 699, currency: 'usd' });
  const refused = (jws, r = root) => assert.throws(() => receipt(jws, r, later), { code: 'receipt' });
  assert.throws(() => receipt(seal(t)), { code: 'receipt' }); // a chain that ends anywhere but at Apple
  refused(seal(t, ['plain', 'mid', 'root'])); refused(seal(t, ['leaf', 'mid', 'root'], 'plain')); refused(seal(t, ['leaf', 'root', 'root']));
  refused(seal({ ...t, bundleId: 'com.someone.else' })); refused(seal({ ...t, productId: 'com.rlichtenstein.grabtwo.battles9999' }));
  const [h, , s] = seal(t).split('.'); refused(`${h}.${Buffer.from(JSON.stringify({ ...t, transactionId: '43' })).toString('base64url')}.${s}`); refused('x');
  // and through the shop, with Xcode's pretend store
  const d = device('app'), fakeJws = p => ['{}', JSON.stringify({ ...t, environment: 'Xcode', transactionId: 'x' + nets + d.headers['x-wallet'], ...p })].map(x => Buffer.from(x).toString('base64url')).join('.') + '.sig';
  assert.equal((await d.shop('apple', { receipt: fakeJws() })).left, 105); assert.equal((await d.shop('apple', { receipt: fakeJws() })).left, 105);
  assert.equal((await d.shop('apple', { receipt: fakeJws({ revocationDate: 1 }) })).left, 5);
  process.env.VERCEL = '1'; assert.equal((await d.shop('apple', { receipt: fakeJws({ transactionId: 'y' }) })).error, 'receipt', 'never believed on the real server'); delete process.env.VERCEL;
});

test('without a database the game is free, as it is today', async () => {
  const url = process.env.DATABASE_URL; delete process.env.DATABASE_URL;
  try { const d = device(); assert.deepEqual(await d.shop('open'), { on: 0 }); delete d.headers['x-wallet']; for (let i = 0; i < 7; i++) assert.ok((await d.judge()).battle) } finally { process.env.DATABASE_URL = url }
});
