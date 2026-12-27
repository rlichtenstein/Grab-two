// Sends the six-digit codes, through Resend. Without a key and a sender the game doesn't offer to move battles.
export const mailing = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
export async function mail(to, subject, text) {
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text }) });
  if (!r.ok) { console.error('mail', r.status, (await r.text()).slice(0, 300)); throw { code: 'mail' } }
}
