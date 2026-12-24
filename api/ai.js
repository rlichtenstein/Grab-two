// The computer opponent, and the judge for games on one phone.
import { ask, fail, JUDGE, FOE } from '../lib/ai.js';
import { checkJudge, checkCpu, judgePrompt, cpuPrompt, cleanVerdict } from '../lib/judge.js';
import { order } from '../lib/paint.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    const { k, q, o } = req.body || {};
    if (k === 'cpu') return res.json(await ask(req, cpuPrompt(checkCpu(q)), FOE));
    const j = checkJudge(q);
    const v = await ask(req, judgePrompt(j), JUDGE, v => cleanVerdict(v, j));
    v.pid = await order(j, v, o?.[0] === 1 ? [1, 0] : [0, 1]).catch(() => undefined); // the picture is a bonus
    res.json(v);
  } catch (e) { fail(res, e) }
}
