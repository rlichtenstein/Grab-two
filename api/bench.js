// temporary: times the judge on candidate models (preview only)
import { judgePrompt, checkJudge, cleanVerdict } from '../lib/judge.js';
const Q = { room: 'toys', spells: [0], f: [
  { picks: ['toys.0', 'toys.7'], bag: ['toys.0', 'toys.7'], past: [], text: 'I stuff the oversized teddy bear on top of the wobbly block tower, glue them together and topple the whole thing onto you.' },
  { picks: ['toys.5', 'toys.1'], bag: ['toys.5', 'toys.1'], past: [], text: 'I throw the train at you.' }] };
const M = [['mistral/mistral-large-3'], ['mistral/mistral-small'], ['mistral/ministral-14b'], ['mistral/mistral-5-flash', 'none'], ['mistral/mistral-5-nano', 'none'], ['mistral/mistral-5-nano', 'low'], ['meta/muse-glimmer-1.5', 'none'], ['meta/muse-glimmer-1.5', 'low'], ['meta/muse-glimmer-1.5'], ['google/gemini-3.1-flash-lite', 'minimal'], ['google/gemini-2.5-flash-lite', 'none'], ['alibaba/qwen3.8-flash', 'none']];
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== 'preview') return res.status(404).end();
  const q = checkJudge(Q), key = req.headers['x-vercel-oidc-token'], out = await Promise.all(M.map(async ([model, effort]) => {
    const t = Date.now(), o = { model, effort };
    try {
      const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', { method: 'POST', signal: AbortSignal.timeout(35000), headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 3000, ...(effort && { reasoning: { effort } }), messages: [{ role: 'user', content: judgePrompt(q) }] }) });
      o.status = r.status; const j = await r.json(), c = j.choices?.[0]; o.ms = Date.now() - t;
      if (!r.ok) return { ...o, err: JSON.stringify(j).slice(0, 160) };
      o.fin = c.finish_reason; o.tok = j.usage?.completion_tokens; const s = c.message.content || '';
      const v = cleanVerdict(JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)), q);
      o.sc = v.f.map(f => f.c + '/' + f.d).join(' '); o.why = v.f[0].why; o.battle = v.battle; o.scene = v.scene;
    } catch (e) { o.ms ??= Date.now() - t; o.fail = String(e).slice(0, 120) }
    return o;
  }));
  res.json(out);
}
