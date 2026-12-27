// Stripe reports payments and refunds here. It counts even if the buyer closes the page before coming back.
import { on } from '../lib/purse.js';
import { signed, event } from '../lib/stripe.js';

export async function POST(req) {
  const body = await req.text(); // the signature covers the exact bytes
  if (!on() || !signed(body, req.headers.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET)) return new Response('no', { status: 400 });
  try { await event(JSON.parse(body)); return new Response('ok') }
  catch (e) { console.error('stripe event', e?.message || e?.code); return new Response('try again', { status: 500 }) } // Stripe sends it again later
}
