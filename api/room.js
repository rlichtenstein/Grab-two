// Two phones, one battle. Each player writes only their own notes; the page works out the rest from both sets.
// Rooms live in Vercel's Runtime Cache for a few hours, then vanish. Each phone keeps its own copy, so a lost note is sent again.
import { getCache } from '@vercel/functions';
import { randomBytes, randomInt } from 'node:crypto';
import { ask, fail, JUDGE } from '../lib/ai.js';
import { checkPlan, checkJudge, judgePrompt, cleanVerdict } from '../lib/judge.js';
import { read, welcome, apart } from '../lib/safe.js';
import { rude } from '../public/safe.js';
import { order } from '../lib/paint.js';
import { on, open, wallet, charge, sql } from '../lib/purse.js';

const TTL = 6 * 3600, ABC = 'BCDFGHJKLMNPQRSTVWXZ';
const cache = () => getCache(), get = k => cache().get('gt:' + k), put = (k, v, ttl = TTL) => cache().set('gt:' + k, v, { ttl });
const no = code => { throw { code } };
// whoever made the room pays for its judge. Kept apart from meta, which both players see.
const host = async (req, code) => { const w = on() && wallet(req); if (w) { await open(req, w); await put(code + ':w', w.id) } };
const name = n => { n = String(n || '').trim().slice(0, 14); return rude(n) ? '' : n };
const cleanDoc = (d, key) => ({ key, name: name(d.name), rev: +d.rev || 0, g: +d.g || 0, rounds: (Array.isArray(d.rounds) ? d.rounds : []).slice(0, 7).map(r => r ? {
  in: +r.in || 0, t1: +r.t1 || 0, t2: +r.t2 || 0, picks: (Array.isArray(r.picks) ? r.picks : []).slice(0, 2).map(String), text: String(r.text || '').slice(0, 600) } : null) });
// an attack that can't go in never gets stored. The page checks first and lets the player try again, so this only stops someone going round it.
async function scrub(req, doc) {
  const rs = doc.rounds.filter(r => r?.text), ok = await read(req, rs.map(r => r.text));
  rs.forEach((r, i) => { if (!ok[i]) r.text = '' });
  return doc;
}
// whose device sits where, kept apart from what the players see. Used for blocking and reports.
const seat = (req, code, slot) => { const w = wallet(req); return w && put(`${code}:u${slot}`, w.id) };
// what the other player may see: everything once both attacks are in, before that only how far they have got
const peek = (d, me) => d && { name: d.name, g: d.g, rounds: d.rounds.map((r, i) => !r || (r.t2 && me?.g === d.g && me.rounds[i]?.t2) ? r : { in: r.in, t1: r.t1, t2: r.t2 }) };

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    const b = req.body || {}, now = Date.now();
    if (b.a === 'new') {
      await welcome(wallet(req));
      const meta = { g: 1, plan: checkPlan(b.plan), secs: b.secs === 120 ? 120 : 60 }, key = randomBytes(9).toString('base64url');
      let code; do code = Array.from({ length: 4 }, () => ABC[randomInt(ABC.length)]).join(''); while (await get(code + ':m'));
      await put(code + ':m', meta); await put(code + ':0', { key, name: name(b.name), rev: 0, g: 1, rounds: [] }); await seat(req, code, 0);
      await host(req, code).catch(e => console.error('host', e?.message)); // tried again when the judge is asked
      return res.json({ code, slot: 0, key, meta, now });
    }
    const code = String(b.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), meta = await get(code + ':m');
    const shut = await get(code + ':shut');
    if (b.a === 'join') {
      const w = wallet(req); await welcome(w);
      if (!meta || shut || await apart(w?.id, await get(code + ':u0'))) no('gone'); if (await get(code + ':1')) no('full');
      const key = randomBytes(9).toString('base64url');
      await put(code + ':1', { key, name: name(b.name), rev: 0, g: meta.g, rounds: [] }); await seat(req, code, 1);
      return res.json({ code, slot: 1, key, meta, now });
    }
    const slot = b.slot === 1 ? 1 : 0;
    let mine = await get(code + ':' + slot);
    if (mine && mine.key !== b.key) no('full');
    if (b.a === 'block') {
      if (!mine) no('gone');
      const w = wallet(req), them = await get(`${code}:u${1 - slot}`), who = (await get(code + ':' + (1 - slot)))?.name || '';
      let id = 0;
      if (on() && w && them && them !== w.id) [{ id }] = await sql`insert into blocks (wallet, other) values (${w.id}, ${them}) on conflict (wallet, other) do update set at = now() returning id::text as id`;
      await put(code + ':shut', 1); // the room closes for both
      return res.json({ id, name: who });
    }
    if (shut) no('gone');
    if (!meta) { // forgotten early: the phone that made the room can bring it back
      if (slot === 0 && b.meta) { await put(code + ':m', { g: +b.meta.g || 1, plan: checkPlan(b.meta.plan), secs: b.meta.secs === 120 ? 120 : 60 }); return res.json({ now, again: 1 }) }
      no('gone');
    }
    if (b.doc && (!mine || +b.doc.rev > mine.rev)) await put(code + ':' + slot, mine = await scrub(req, cleanDoc(b.doc, String(b.key).slice(0, 20))));
    if (b.a === 'again' && slot === 0) { meta.g++; meta.plan = checkPlan(b.plan); meta.secs = b.secs === 120 ? 120 : 60; await put(code + ':m', meta); return res.json({ now, meta }) }

    const g = +b.g || meta.g, rk = r => `${code}:r:${g}:${r}`, other = await get(code + ':' + (1 - slot));
    if (b.a === 'judge' || b.a === 'score') {
      const r = Math.min(6, Math.max(0, b.r | 0)), docs = slot ? [other, mine] : [mine, other];
      if (docs.some(d => !d || d.g !== g || !d.rounds[r]?.t2) || !meta.plan[r] || meta.g !== g) no('early');
      let v = await get(rk(r));
      if (!v && b.a === 'score') v = { sc: [0, 1].map(p => ({ c: Math.min(10, Math.max(0, b.sc?.[p]?.c | 0)), d: Math.min(10, Math.max(0, b.sc?.[p]?.d | 0)), why: '' })), story: '' };
      if (!v) {
        if (await get(rk(r) + ':busy')) no('busy');
        await put(rk(r) + ':busy', 1, 45);
        try {
          await welcome(wallet(req));
          if (slot === 0) await host(req, code);
          const o = randomInt(2) ? [0, 1] : [1, 0]; // the judge never knows who is who
          const q = checkJudge({ room: meta.plan[r].room, spells: meta.plan.slice(0, r + 1).map(x => x.spell), f: o.map(p => ({ picks: docs[p].rounds[r].picks,
            bag: docs[p].rounds.slice(0, r + 1).flatMap(x => x?.picks || []), past: docs[p].rounds.slice(0, r).map(x => x?.text || ''), text: docs[p].rounds[r].text })) });
          let paid = false;
          const a = await charge(await get(code + ':w'), p => ask(req, judgePrompt(q), JUDGE, v => cleanVerdict(v, q), paid = p)), sc = [], u = [];
          o.forEach((p, i) => { sc[p] = a.f[i]; u[p] = a.scene?.u[i] });
          v = { sc, story: a.battle.replace(/\[([12])\]/g, (_, n) => `[${o[n - 1]}]`), scene: a.scene && { ...a.scene, u }, pid: await order(q, a, o, paid).catch(() => undefined) }; // [0] and [1] are now the two seats
        } catch (e) { await cache().delete('gt:' + rk(r) + ':busy'); throw e }
      }
      await put(rk(r), v); await put(code + ':m', meta);
    }
    const n = Math.max(mine?.rounds.length || 0, other?.rounds.length || 0), list = await Promise.all(Array.from({ length: n }, (_, i) => get(rk(i))));
    res.json({ now, g: meta.g, meta: meta.g !== +b.g ? meta : undefined, other: peek(other, mine), res: list });
  } catch (e) { fail(res, e) }
}
