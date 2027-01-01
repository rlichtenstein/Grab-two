// The three things the shop needs from Stripe, over its plain web API. Whether real money moves depends only on which key is in STRIPE_SECRET_KEY.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PACKS, credit, refund } from './purse.js';

const APP = 'grab-two'; // the same Stripe account may sell other things, so every sale here is marked
export const selling = () => !!process.env.STRIPE_SECRET_KEY;

async function stripe(path, form) {
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method: form ? 'POST' : 'GET', signal: AbortSignal.timeout(15000),
    headers: { authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'stripe-version': '2025-03-31.basil', ...(form && { 'content-type': 'application/x-www-form-urlencoded' }) },
    body: form && new URLSearchParams(form).toString()
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('stripe', r.status, j.error?.type, j.error?.message); throw { code: r.status === 404 ? 'gone' : 'shop' } }
  return j;
}

// Stripe is the seller (its Managed Payments): it works out sales tax, adds it to the price, files it, and answers disputes.
// That has to be switched on in Stripe too, and it refuses some options, such as text beside the pay button.
export const checkout = (battles, w, site, room) => stripe('checkout/sessions', {
  mode: 'payment', client_reference_id: w.id, 'managed_payments[enabled]': true,
  'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': PACKS[battles],
  'line_items[0][price_data][product_data][name]': `${battles} battles`,
  'line_items[0][price_data][product_data][description]': `Grab Two and Fight! ${battles} rounds scored by the AI judge.`,
  'line_items[0][price_data][product_data][tax_code]': 'txcd_10201003', // video games, streamed, not a subscription, limited rights
  'line_items[0][price_data][tax_behavior]': 'exclusive', // tax goes on top of the price
  'metadata[app]': APP, 'metadata[battles]': battles,
  'payment_intent_data[metadata][app]': APP,
  success_url: `${site}/?${room ? `room=${room}&` : ''}paid={CHECKOUT_SESSION_ID}`, cancel_url: `${site}/?${room ? `room=${room}&` : ''}shop=1`
}).then(s => s.url);

// Counts a finished payment, once, however many times it is reported.
export async function settle(s) {
  const battles = +s.metadata?.battles;
  if (s.metadata?.app !== APP || !PACKS[battles] || !/^[0-9a-f]{64}$/.test(s.client_reference_id || '')) return 'other';
  if (s.payment_status !== 'paid') return 'waiting';
  await credit({ id: s.payment_intent, wallet: s.client_reference_id, kind: 'web', battles, cents: s.amount_total, currency: s.currency, email: s.customer_details?.email, test: !s.livemode });
  return battles;
}
export const session = id => stripe('checkout/sessions/' + id);

// Stripe signs what it sends. Anything else is ignored.
export function signed(body, header, secret, now = Date.now() / 1000) {
  const parts = String(header || '').split(',').map(x => x.split('=')), t = parts.find(p => p[0] === 't')?.[1];
  if (!secret || !t || Math.abs(now - t) > 300) return false;
  const want = createHmac('sha256', secret).update(t + '.' + body).digest();
  return parts.some(([k, v]) => { const b = k === 'v1' && Buffer.from(v || '', 'hex'); return b && b.length === want.length && timingSafeEqual(b, want) });
}

export async function event(e) {
  const o = e.data.object;
  if (e.type === 'checkout.session.completed' || e.type === 'checkout.session.async_payment_succeeded') return settle(o);
  // refund() ignores payments that were never one of ours
  if (e.type === 'charge.refunded' && o.refunded && o.payment_intent) return refund(o.payment_intent);
  if (e.type === 'charge.dispute.created' && o.payment_intent) return refund(o.payment_intent);
}
