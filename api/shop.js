// The shop: how many battles are left, buying a pack, and getting paid battles back on another device.
import { createHash, randomInt } from 'node:crypto';
import { allow, fail } from '../lib/ai.js';
import { on, look, open, wallet, sql, credit, refund, PACKS } from '../lib/purse.js';
import { selling, checkout, session, settle } from '../lib/stripe.js';
import { receipt } from '../lib/apple.js';
import { mail, mailing } from '../lib/mail.js';

const no = code => { throw { code } };
const price = c => '$' + (c / 100).toFixed(2);
const address = e => { e = String(e || '').trim().toLowerCase(); return e.length < 200 && /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test(e) ? e : no('email') };
const scramble = (e, c) => createHash('sha256').update(e + ':' + c).digest('hex');
const site = req => { const h = String(req.headers.host || ''); return (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h) ? 'http://' : 'https://') + h };

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    const b = req.body || {};
    if (!on()) return res.json({ on: 0 });
    const w = wallet(req) || no('bad');

    if (b.a === 'open') return res.json({ on: 1, left: (await look(req, w)).left, mail: mailing(), packs: selling() ? Object.entries(PACKS).reverse().map(([n, c]) => ({ id: n, battles: +n, price: price(c) })) : [] });

    await allow(req, 'shop', 40, 3000);
    if (b.a === 'buy') {
      if (!selling() || !Object.hasOwn(PACKS, String(b.pack))) no('shop');
      await open(req, w); // now, so that buying first doesn't cost the free battles
      return res.json({ url: await checkout(+b.pack, w, site(req), /^[A-Z]{4}$/.test(b.room) ? b.room : '') });
    }
    if (b.a === 'paid') {
      if (!/^cs_(test|live)_\w{10,200}$/.test(b.id)) no('bad');
      const got = await settle(await session(b.id));
      if (got === 'other') no('bad');
      return res.json({ added: +got || 0, left: (await look(req, w)).left });
    }
    if (b.a === 'apple') {
      const t = receipt(b.receipt);
      await open(req, w);
      if (t.refunded) await refund(t.id); else await credit({ ...t, wallet: w.id, kind: w.kind });
      return res.json({ left: (await look(req, w)).left });
    }
    if (b.a === 'code') {
      if (!mailing()) no('shop');
      const e = address(b.email);
      await allow(req, 'code', 6, 300);
      const code = String(randomInt(1e6)).padStart(6, '0');
      // the answer is the same whether or not the address has ever bought anything
      const [sent] = await sql`insert into codes (email, hash) select ${e}, ${scramble(e, code)} where exists (select 1 from orders where email = ${e} and id not like 'apple:%')
        on conflict (email) do update set hash = excluded.hash, tries = 0, sent = now() where codes.sent < now() - interval '1 minute' returning 1 as ok`;
      if (sent) await mail(e, `${code} is your Grab Two and Fight! code`, `Your code is ${code}. Type it into the game to move your battles to that device. It works for 10 minutes.\n\nIf you didn't ask for this, ignore it. Nobody can move your battles without the code.`);
      return res.json({ ok: 1 });
    }
    if (b.a === 'move') {
      const e = address(b.email);
      await allow(req, 'move', 20, 1000);
      const [c] = await sql`update codes set tries = tries + 1 where email = ${e} and tries < 5 and sent > now() - interval '10 minutes' returning hash`;
      if (!c || c.hash !== scramble(e, String(b.code || '').replace(/\D/g, ''))) no('code');
      await sql`delete from codes where email = ${e}`;
      await open(req, w);
      const [{ n }] = await sql`select gt_move(${e}, ${w.id}) as n`;
      return res.json({ moved: n, left: (await look(req, w)).left });
    }
    no('bad');
  } catch (e) { fail(res, e) }
}
