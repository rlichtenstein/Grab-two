// The computer opponent, and the judge for games on one phone.
import { getCache } from '@vercel/functions';
import { ask, fail, JUDGE, FOE } from '../lib/ai.js';
import { checkJudge, checkCpu, judgePrompt, cpuPrompt, cleanVerdict } from '../lib/judge.js';
import { must, pass, welcome } from '../lib/safe.js';
import { rude } from '../public/safe.js';
import { order } from '../lib/paint.js';
import { on, look, open, wallet, charge } from '../lib/purse.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    const { k, q, o, n } = req.body || {}, w = on() ? wallet(req) : null;
    if (k === 'cpu') {
      const c = checkCpu(q), has = on() ? await look(req, w) : { left: 1 };
      if (has.left < 1) throw { code: 'broke' };
      await must(req, c.past);
      const a = await ask(req, cpuPrompt(c), FOE, v => rude(v?.attack) ? (() => { throw { code: 'bad' } })() : v, has.paid > 0);
      await pass(a.attack); // it comes back with the next question to the judge
      return res.json(a);
    }
    const j = checkJudge(q);
    // a phone that lost the answer on its way asks again about the same round, and must not pay twice
    const kept = w && /^[\w-]{8,40}$/.test(n) && `gt:n:${w.id}:${n}`, before = kept && await getCache().get(kept);
    if (before) return res.json(before);
    await welcome(w);
    await must(req, j.f.flatMap(f => [f.text, ...f.past])); // before anything is paid for, judged or painted
    if (on()) await open(req, w);
    let paid = false;
    const v = await charge(w?.id, p => ask(req, judgePrompt(j), JUDGE, v => cleanVerdict(v, j), paid = p));
    v.pid = await order(j, v, o?.[0] === 1 ? [1, 0] : [0, 1], paid).catch(() => undefined); // the picture is a bonus
    if (kept) await getCache().set(kept, v, { ttl: 3600 }).catch(() => {});
    res.json(v);
  } catch (e) { fail(res, e) }
}
