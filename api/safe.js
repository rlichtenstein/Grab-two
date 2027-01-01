// Keeping the game friendly: reading an attack before it goes in, reports, and lifting a block. Blocking itself is in room.js, where the other player is known.
import { getCache } from '@vercel/functions';
import { allow, fail } from '../lib/ai.js';
import { read } from '../lib/safe.js';
import { on, sql, wallet } from '../lib/purse.js';
import { kept } from '../lib/paint.js';
import { mail, mailing } from '../lib/mail.js';

const no = code => { throw { code } };
const cut = (t, n) => String(t ?? '').slice(0, n);
const WHY = ['story', 'picture', 'attack', 'name', 'other'];

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    const b = req.body || {}, w = wallet(req);
    if (b.a === 'check') return res.json({ ok: (await read(req, [b.text]))[0] ? 1 : 0 });
    if (!on() || !w) no('bad');
    if (b.a === 'report') {
      await allow(req, 'report', 20, 300);
      const why = WHY.includes(b.why) ? b.why : 'other', two = a => [0, 1].map(i => cut(a?.[i], 600)), code = /^[A-Z]{4}$/.test(b.room) ? b.room : '', slot = b.slot === 1 ? 1 : 0;
      // only someone sitting in the room can point at the other player in it
      const [mine, other] = code ? await Promise.all([slot, 1 - slot].map(s => getCache().get(`gt:${code}:u${s}`))) : [];
      const about = mine === w.id && other || null, picture = /^[\w-]{16}$/.test(b.pid) ? await kept(b.pid).catch(() => null) : null;
      const what = { note: cut(b.note, 500), names: two(b.names).map(n => n.slice(0, 20)), texts: two(b.texts), story: cut(b.story, 1200), remarks: two(b.remarks), place: cut(b.place, 40), app: w.kind };
      await sql`delete from reports where at < now() - interval '90 days'`;
      const [{ id }] = await sql`insert into reports (wallet, about, why, what, picture) values (${w.id}, ${about}, ${why}, ${JSON.stringify(what)}, ${picture}) returning id::text as id`;
      console.log('report', id, why);
      if (mailing() && process.env.REPORT_TO) await mail(process.env.REPORT_TO, `Grab Two and Fight!: report ${id} (${why})`,
        [`About: ${why}`, `Note: ${what.note || '-'}`, ...[0, 1].map(i => `${what.names[i]} wrote: ${what.texts[i] || '-'}`), `Story: ${what.story || '-'}`, `Judge: ${what.remarks.join(' / ')}`, `Picture kept: ${picture ? 'yes' : 'no'}`, `Player reported: ${about || 'not known'}`].join('\n\n')).catch(() => {});
      return res.json({ id });
    }
    if (b.a === 'unblock') { await sql`delete from blocks where id = ${/^\d{1,15}$/.test(b.id) ? b.id : 0} and wallet = ${w.id}`; return res.json({ ok: 1 }) }
    no('bad');
  } catch (e) { fail(res, e) }
}
