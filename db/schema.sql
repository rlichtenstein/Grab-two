-- Who has how many judged battles. Lives in Neon. Safe to run again: it changes nothing that is already there.
-- A wallet is one browser or one iPhone. Its id is the SHA-256 of a secret only that device holds, so this table can't be used to spend anyone's battles.
create table if not exists wallets (
  id text primary key,
  kind text not null check (kind in ('web', 'app')),
  free int not null check (free >= 0),
  paid int not null default 0 check (paid >= 0),
  created timestamptz not null default now()
);
-- One row per pack sold. The id is Stripe's checkout session or 'apple:' plus Apple's transaction, so nothing is counted twice.
create table if not exists orders (
  id text primary key,
  wallet text not null references wallets(id),
  battles int not null check (battles > 0),
  cents int, currency text, email text,
  test boolean not null default false,
  at timestamptz not null default now(),
  refunded timestamptz
);
create index if not exists orders_email on orders (email);
create index if not exists orders_wallet on orders (wallet);
-- One row per judged battle. 'held' while the judge is thinking, then 'spent', or gone again if the judge never answered.
create table if not exists uses (
  id bigint generated always as identity primary key,
  wallet text not null references wallets(id),
  paid boolean not null,
  spent boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists uses_held on uses (wallet) where not spent;
-- Six-digit codes for getting battles back on another device.
create table if not exists codes (email text primary key, hash text not null, tries int not null default 0, sent timestamptz not null default now());

-- What players reported. Kept for 90 days at most (api/safe.js clears them). wallet is who reported, about the other player in a two-device game.
create table if not exists reports (
  id bigint generated always as identity primary key,
  wallet text not null, about text,
  why text not null, what jsonb not null, picture text,
  at timestamptz not null default now(),
  done text -- what was done about it
);
-- Players who never want to meet again. It works both ways.
create table if not exists blocks (
  id bigint generated always as identity primary key,
  wallet text not null, other text not null,
  at timestamptz not null default now(),
  unique (wallet, other)
);
create index if not exists blocks_other on blocks (other);
-- Devices shut out of the judge and of rooms after a report.
create table if not exists stops (wallet text primary key, why text, at timestamptz not null default now());

-- Opens a wallet if it is new, hands back battles held by a judge that never finished, and says what is in it.
create or replace function gt_open(w text, k text, gift int) returns table (free int, paid int) language plpgsql as $$
#variable_conflict use_column
declare f int; p int;
begin
  insert into wallets (id, kind, free) values (w, k, gift) on conflict (id) do nothing;
  perform 1 from wallets where id = w for update;
  with old as (delete from uses u where u.wallet = w and not u.spent and u.at < now() - interval '2 minutes' returning u.paid)
    select count(*) filter (where not old.paid), count(*) filter (where old.paid) into f, p from old;
  return query update wallets x set free = x.free + f, paid = x.paid + p where x.id = w returning x.free, x.paid;
end $$;

-- Takes one battle, free ones first. No row back means the wallet is empty.
create or replace function gt_take(w text) returns table (id bigint, paid boolean) language plpgsql as $$
#variable_conflict use_column
declare x wallets;
begin
  select * into x from wallets where id = w for update;
  if x.id is null or x.free + x.paid < 1 then return; end if;
  update wallets set free = x.free - (x.free > 0)::int, paid = x.paid - (x.free = 0)::int where id = w;
  return query insert into uses (wallet, paid) values (w, x.free = 0) returning uses.id, uses.paid;
end $$;

-- The judge answered (ok), or it didn't and the battle goes back.
create or replace function gt_settle(u bigint, ok boolean) returns void language plpgsql as $$
declare x uses;
begin
  if ok then update uses set spent = true where id = u; return; end if;
  delete from uses where id = u and not spent returning * into x;
  if x.id is not null then
    update wallets set free = free + (not x.paid)::int, paid = paid + x.paid::int where id = x.wallet;
  end if;
end $$;

-- Adds a pack once. False if this order was already counted.
create or replace function gt_credit(o text, w text, k text, n int, c int, cur text, mail text, is_test boolean) returns boolean language plpgsql as $$
begin
  insert into wallets (id, kind, free) values (w, k, 0) on conflict (id) do nothing;
  insert into orders (id, wallet, battles, cents, currency, email, test) values (o, w, n, c, cur, lower(mail), is_test) on conflict (id) do nothing;
  if not found then return false; end if;
  update wallets set paid = paid + n where id = w;
  return true;
end $$;

-- Takes a refunded pack back out, wherever its battles are now. What was already played is not owed.
create or replace function gt_refund(o text) returns boolean language plpgsql as $$
declare x orders;
begin
  update orders set refunded = now() where id = o and refunded is null returning * into x;
  if x.id is null then return false; end if;
  update wallets set paid = greatest(0, paid - x.battles) where id = x.wallet;
  return true;
end $$;

-- Moves the paid battles bought with this email to another browser. Only call it once the email is proven.
create or replace function gt_move(mail text, w text) returns int language plpgsql as $$
declare src text[]; n int;
begin
  select array_agg(distinct wallet) into src from orders where email = lower(mail) and wallet <> w and id not like 'apple:%';
  if src is null then return 0; end if;
  perform 1 from wallets where id = any(src || w) order by id for update;
  select coalesce(sum(paid), 0) into n from wallets where id = any(src);
  update wallets set paid = 0 where id = any(src);
  update wallets set paid = paid + n where id = w;
  update orders set wallet = w where wallet = any(src);
  update uses set wallet = w where wallet = any(src) and paid and not spent;
  return n;
end $$;
