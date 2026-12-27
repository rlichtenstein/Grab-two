// How many judged battles each device has left. The count lives in Neon (db/schema.sql), so nobody can change it from a browser.
// Without DATABASE_URL there is no paywall: the game is free for everyone, inside the daily limits in ai.js.
import { createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';
import { neon } from '@neondatabase/serverless';

export const FREE = 5;
export const PACKS = { 25: 199, 100: 699 }; // battles: price in cents, on the website. Apple keeps its own prices.
const GIFTS_PER_DAY = 10; // how many new players at one internet address get the free battles, so a private window isn't an endless supply

export const on = () => !!process.env.DATABASE_URL;
let db;
export const sql = (...a) => (db ||= neon(process.env.DATABASE_URL))(...a);

// The device sends a long random secret it made up itself. Only a scrambled form of it is ever stored.
export function wallet(req) {
  const [, kind, key] = /^(web|app)-([\w-]{40,64})$/.exec(String(req.headers['x-wallet'] || '')) || [];
  return key ? { kind, id: createHash('sha256').update(kind + key).digest('hex') } : null;
}

const gifts = req => 'gt:gift:' + createHash('sha256').update(String(req.headers['x-forwarded-for'] || '')).digest('hex').slice(0, 16) + ':' + new Date().toISOString().slice(0, 10);

// what is in it, without writing anything down for someone who is only looking
export async function look(req, w = wallet(req)) {
  if (!w) return { free: 0, paid: 0, left: 0 };
  const [r] = await sql`select o.free, o.paid from wallets w, lateral gt_open(w.id, w.kind, 0) o where w.id = ${w.id}`;
  const { free, paid } = r || { free: ((await getCache().get(gifts(req))) || 0) < GIFTS_PER_DAY ? FREE : 0, paid: 0 };
  return { free, paid, left: free + paid };
}

export async function open(req, w = wallet(req)) {
  if (!w) throw { code: 'broke' };
  const [known] = await sql`select 1 from wallets where id = ${w.id}`;
  let gift = FREE;
  if (!known) {
    const c = getCache(), k = gifts(req), n = (await c.get(k)) || 0;
    if (n >= GIFTS_PER_DAY) gift = 0; else await c.set(k, n + 1, { ttl: 86400 });
  }
  const [r] = await sql`select * from gt_open(${w.id}, ${w.kind}, ${gift})`;
  return { free: r.free, paid: r.paid, left: r.free + r.paid };
}

// Holds one battle while work(paid) asks the judge. If the judge fails, the battle goes back.
export async function charge(id, work) {
  if (!on()) return work(false);
  const [use] = id ? await sql`select id, paid from gt_take(${id})` : [];
  if (!use) throw { code: 'broke' };
  let ok = false;
  try { const v = await work(use.paid); ok = true; return v }
  finally { await sql`select gt_settle(${use.id}, ${ok})`.catch(e => console.error('battle not settled', e?.message)) } // gt_open hands back what is left hanging
}

export const credit = o => sql`select gt_credit(${o.id}, ${o.wallet}, ${o.kind}, ${o.battles}, ${o.cents ?? null}, ${o.currency ?? null}, ${o.email ?? null}, ${!!o.test}) as added`.then(r => r[0].added);
export const refund = id => sql`select gt_refund(${id}) as taken`.then(r => r[0].taken);
