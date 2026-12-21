// The computer opponent, and the judge for games on one phone.
import { ask, fail, JUDGE, FOE } from '../lib/ai.js';
import { checkJudge, checkCpu, judgePrompt, cpuPrompt, cleanVerdict } from '../lib/judge.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    const { k, q } = req.body || {};
    if (k === 'cpu') return res.json(await ask(req, cpuPrompt(checkCpu(q)), FOE));
    res.json(await ask(req, judgePrompt(checkJudge(q)), JUDGE, cleanVerdict));
  } catch (e) { fail(res, e) }
}
