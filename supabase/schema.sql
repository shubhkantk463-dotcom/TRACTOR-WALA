-- ============================================================
--  TRACTOR WALA — Supabase structure (v4 · professional)
--  ------------------------------------------------------------
--  अब Google Sheet बीच से हट गया। दो ही असली जगह हैं:
--    1) SUPABASE  — असली हिसाब (Postgres) + Realtime + Edge Functions
--    2) FIREBASE  — एन्क्रिप्टेड ऑफ़लाइन कैश + फ़ोटो + लॉगिन
--
--  कहाँ चलाना है:
--    supabase.com → project kmzgjgnkdzedfnlotlzz
--    → SQL Editor → New query → नीचे का पूरा कोड पेस्ट → Run
--
--  ✅ दोबारा चलाने पर सुरक्षित है (हर step अलग, एक फेल हो तो बाकी चलते हैं)
--  ✅ पुराना tw_rows टेबल भी बना रहता है (पुराना डेटा सुरक्षित)
-- ============================================================

-- ─────────────────────────────────────────────────────────────
--  0) नीचे एक "घर" (household) — आप, पापा, जो भी, सबका हिसाब यहीं
-- ─────────────────────────────────────────────────────────────
create table if not exists public.tw_households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  pin_hash    text,                          -- डालने वाले पन्ने का PIN (hash)
  pin_hint    text,
  created_at  timestamptz not null default now()
);

/* परिवार का घर — ID हर project में एक जैसी रखी गई है, ताकि
   (1) डेटा एक project से दूसरे में उठाया जा सके, और
   (2) RLS उसे दिखाए (tw_allowed → tw_home)।
   डेटा कभी delete नहीं होता — इसलिए यह घर हमेशा मौजूद रहेगा। */
do $tw$
declare h constant uuid := '6892b572-8bc6-4268-b3c1-17b2a5f4b62b'::uuid;
begin
  insert into public.tw_households (id, name)
  values (h, 'TRACTOR WALA')
  on conflict (id) do nothing;
  raise notice 'OK: household %', h;
end $tw$;

-- हर टेबल में यही घर डाला जाएगा (default)
-- tw_home() भी हमेशा उसी fixed ID पर — तभी उठाया गया डेटा दिखता है
do $tw$
declare h constant uuid := '6892b572-8bc6-4268-b3c1-17b2a5f4b62b'::uuid;
begin
  execute format(
    'create or replace function public.tw_home() returns uuid language sql stable as %L',
    format('select %L::uuid', h::text));
  raise notice 'OK: tw_home() = %', h;
exception when others then
  raise notice 'FAIL tw_home: %', sqrrm;
end $tw$;

-- घर के सदस्य (Supabase Auth uid → घर) — Papa लॉगिन करके अपना हिसाब देख सके
create table if not exists public.tw_members (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null default public.tw_home(),
  role        text not null default 'member',      -- owner | member
  display_name text,
  created_at  timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
--  1) मुख्य टेबल — ऐप के हिसाब के हिस्से
-- ─────────────────────────────────────────────────────────────

-- किसान ─────────────────────────────────────────────────────
create table if not exists public.tw_farmers (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  name         text not null,
  mobile       text,
  village      text,                 -- गाँव / टोला
  field_name   text,                 -- खेती का नाम
  land_acres   numeric(12,3),
  label        text,                 -- खाता-लेबल (अपने हिसाब से)
  status       text not null default 'active',
  note         text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- सीजन ──────────────────────────────────────────────────────
create table if not exists public.tw_seasons (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  name         text not null,        -- खरीफ 2026
  start_date   date,
  end_date     date,
  is_open      boolean not null default true,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- रेट कार्ड ────────────────────────────────────────────────
create table if not exists public.tw_rates (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  impl_id      text not null,        -- jutaai, buvai, kataai…
  impl_name    text not null,        -- जुताई, बुवाई…
  unit         text not null,        -- टीना, एकड़, घंटा…
  rate         numeric(14,2) not null default 0,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (household_id, impl_id, unit)
);

-- डायरी एंट्री (सबसे अहम टेबल) ─────────────────────────────
create table if not exists public.tw_entries (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  seq          bigint,
  entry_date   date not null,
  entry_time   text,
  farmer_id    text not null references public.tw_farmers (id) on delete restrict,
  field_name   text,
  crop         text,
  season_id    text references public.tw_seasons (id) on delete set null,
  impl_id      text,
  impl_name    text,                 -- जुताई
  unit         text,                 -- टीना
  qty          numeric(14,3) not null default 0,
  rate_manual  numeric(14,2),        -- हाथ से दर (वैकल्पिक)
  rate_applied numeric(14,2) not null default 0,   -- लागू दर (रट कार्ड से)
  amount       numeric(14,2) not null default 0,     -- कुल बिल
  paid         numeric(14,2) not null default 0,     -- कुल जमा (FIFO से)
  mode         text,                 -- cash | upi | advance | pending…
  note         text,
  locked       boolean not null default true,
  created_by   text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- भुगतान (FIFO बँटवारा अलग टेबल में) ─────────────────────────
create table if not exists public.tw_payments (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  farmer_id    text not null references public.tw_farmers (id) on delete restrict,
  pay_date     date not null,
  amount       numeric(14,2) not null default 0,
  mode         text,
  note         text,
  created_by   text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- FIFO बँटवारा: कौन-सा भुगतान किस एंट्री में लगा
create table if not exists public.tw_payment_allocations (
  id           bigserial primary key,
  household_id uuid not null default public.tw_home(),
  payment_id   text not null references public.tw_payments (id) on delete cascade,
  entry_id     text not null references public.tw_entries (id) on delete cascade,
  amount       numeric(14,2) not null default 0,
  created_at   timestamptz not null default now(),
  unique (payment_id, entry_id)
);

-- पिछला बकाया (नया सीजन शुरू होने पर) ───────────────────────
create table if not exists public.tw_openings (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  farmer_id    text not null references public.tw_farmers (id) on delete restrict,
  old_season   text,
  amount       numeric(14,2) not null default 0,
  paid         numeric(14,2) not null default 0,
  note         text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- खर्चा (डीज़ल + मेन्टेनेंस) ────────────────────────────────
create table if not exists public.tw_expenses (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  category     text not null default 'diesel',   -- diesel | maintenance | other
  entry_date   date not null,
  amount       numeric(14,2) not null default 0,
  litres       numeric(10,2),
  driver_id    text,
  note         text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- ड्राइवर / हाज़िरी / पगार ────────────────────────────────────
create table if not exists public.tw_drivers (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  name         text not null,
  monthly_salary numeric(14,2) not null default 0,
  start_date   date,
  end_date     date,
  status       text not null default 'active',
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

create table if not exists public.tw_attendance (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  driver_id    text not null references public.tw_drivers (id) on delete cascade,
  work_date    date not null,
  status       text not null default 'present',   -- present | absent | half | leave
  half_day     boolean not null default false,
  note         text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

create table if not exists public.tw_salary_payments (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  driver_id    text not null references public.tw_drivers (id) on delete cascade,
  pay_date     date not null,
  amount       numeric(14,2) not null default 0,
  mode         text,
  note         text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- बुकिंग ────────────────────────────────────────────────────
create table if not exists public.tw_bookings (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  farmer_id    text references public.tw_farmers (id) on delete set null,
  customer_name text,
  mobile       text,
  book_date    date not null,
  slot         text,                 -- सुबह / दोपहर / शाम
  work_name    text,
  area         text,
  qty          numeric(14,3),
  rate         numeric(14,2),
  amount       numeric(14,2) not null default 0,
  advance      numeric(14,2) not null default 0,
  status       text not null default 'booked',
  note         text,
  v            bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb
);

-- सेटिंग्स (नाम, क्षेत्र, PIN आदि) ──────────────────────────
create table if not exists public.tw_settings (
  id           text primary key,
  household_id uuid not null default public.tw_home(),
  key          text not null,
  value        jsonb,
  v            bigint not null default 0,
  updated_at   timestamptz not null default now(),
  raw          jsonb not null default '{}'::jsonb,
  unique (household_id, key)
);

-- ऑफ़लाइन सिंक का हिसाब (कौन-सी पंक्ति कब गई) ───────────────
create table if not exists public.tw_sync_log (
  id           bigserial primary key,
  household_id uuid not null default public.tw_home(),
  tbl          text not null,
  row_id       text not null,
  v            bigint,
  actor        text,
  note         text,
  created_at   timestamptz not null default now()
);

-- पुराना सादा टेबल (legacy) — पुराना डेटा यहीं से आएगा
create table if not exists public.tw_rows (
  id          text primary key,
  tbl         text not null,
  v           bigint not null default 0,
  data        jsonb not null default jsonb_build_object(),
  updated_at  timestamptz not null default now()
);

-- पुरानी टेबल में भी घर जोड़ दो (नए RLS नियम एक जैसे चलें)
do $tw$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'tw_rows'
                   and column_name = 'household_id') then
    alter table public.tw_rows add column household_id uuid not null default public.tw_home();
    raise notice 'OK: tw_rows.household_id जुड़ा';
  end if;
exception when others then
  raise notice 'FAIL tw_rows.household_id: %', sqlerrm;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  2) इंडेक्स (तेज़ सर्च)
-- ─────────────────────────────────────────────────────────────
create index if not exists tw_farmers_hh_idx     on public.tw_farmers (household_id);
create index if not exists tw_entries_hh_date_idx on public.tw_entries (household_id, entry_date, seq);
create index if not exists tw_entries_farmer_idx  on public.tw_entries (farmer_id, entry_date, seq);
create index if not exists tw_entries_season_idx on public.tw_entries (season_id);
create index if not exists tw_payments_farmer_idx on public.tw_payments (farmer_id, pay_date);
create index if not exists tw_alloc_entry_idx     on public.tw_payment_allocations (entry_id);
create index if not exists tw_rows_tbl_idx       on public.tw_rows (tbl);
create index if not exists tw_rows_updated_idx   on public.tw_rows (updated_at desc);

-- ─────────────────────────────────────────────────────────────
--  3) ट्रिगर — हर बदलाव पर updated_at / v
-- ─────────────────────────────────────────────────────────────

-- यह फ़ंक्शन पहले (ट्रिगर इसी पर निर्भर हैं)
create or replace function public.tw_touch() returns trigger
language plpgsql as $tw$
begin
  new.updated_at := now();
  if (tg_op = 'UPDATE') then
    new.v := greatest(coalesce(new.v, 0), coalesce(old.v, 0)) + 1;
  end if;
  return new;
end $tw$;

do $tw$
declare t text;
begin
  foreach t in array array[
    'tw_farmers','tw_seasons','tw_rates','tw_entries','tw_payments',
    'tw_openings','tw_expenses','tw_drivers','tw_attendance',
    'tw_salary_payments','tw_bookings','tw_settings'
  ] loop
    execute format($f$
      drop trigger if exists %I_touch on public.%I;
      create trigger %I_touch before update on public.%I
        for each row execute function public.tw_touch();
    $f$, t, t, t, t);
  end loop;
  raise notice 'OK: triggers';
exception when others then
  raise notice 'FAIL triggers: %', sqlerrm;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  4) FIFO + हिसाब के व्यू (ऐप और रिपोर्ट दोनों यहीं से पढ़ेंगे)
-- ─────────────────────────────────────────────────────────────

-- हर एंट्री पर FIFO: कुल जमा में से कितना इसी एंट्री पर लगा, और उसके बाद बकाया
create or replace view public.v_entry_fifo as
select
  e.id,
  e.household_id,
  e.farmer_id,
  e.entry_date,
  e.seq,
  e.crop,
  e.season_id,
  e.amount,
  coalesce(a.paid_alloc, 0)          as paid_alloc,
  e.amount - coalesce(a.paid_alloc, 0) as due_after,
  coalesce(running.due, 0)           as balance_after
from public.tw_entries e
left join (
  select entry_id, sum(amount) as paid_alloc
  from public.tw_payment_allocations group by entry_id
) a on a.entry_id = e.id
left join lateral (
  select sum(x.amount - x.paid) as due
  from public.tw_entries x
  where x.farmer_id = e.farmer_id
    and (x.entry_date, coalesce(x.seq, 0)) <= (e.entry_date, coalesce(e.seq, 0))
) running on true;

-- किसान का हिसाब (बिल / जमा / बकाया)
create or replace view public.v_farmer_balance as
select
  e.household_id,
  e.farmer_id,
  f.name as farmer_name,
  f.mobile,
  f.village,
  coalesce(sum(e.amount), 0)                                          as billed,
  coalesce(sum(coalesce(a.paid_alloc, 0)), 0)                          as paid,
  coalesce(sum(e.amount), 0) - coalesce(sum(coalesce(a.paid_alloc, 0)), 0) as pending,
  coalesce(o.opening_due, 0)                                           as opening_due,
  count(e.id)                                                          as entry_count
from public.tw_entries e
join public.tw_farmers f on f.id = e.farmer_id
left join (
  select entry_id, sum(amount) as paid_alloc
  from public.tw_payment_allocations group by entry_id
) a on a.entry_id = e.id
left join lateral (
  select sum(greatest(0, x.amount - x.paid)) as opening_due
  from public.tw_openings x where x.farmer_id = e.farmer_id
) o on true
group by e.household_id, e.farmer_id, f.name, f.mobile, f.village, o.opening_due;

-- सीजन का P&L
create or replace view public.v_season_pnl as
select
  s.household_id,
  s.id as season_id,
  s.name as season_name,
  coalesce(inc.total, 0)      as income,
  coalesce(exp.total, 0)      as expense,
  coalesce(inc.total, 0) - coalesce(exp.total, 0) as net
from public.tw_seasons s
left join lateral (
  select sum(e.amount) as total from public.tw_entries e where e.season_id = s.id
) inc on true
left join lateral (
  select sum(x.amount) as total from public.tw_expenses x
  where x.entry_date between coalesce(s.start_date, s.created_at::date) and coalesce(s.end_date, s.created_at::date)
) exp on true;

-- शाम की ताली (रोज़ाना क्या-क्या मिला)
create or replace view public.v_evening_tally as
select
  e.household_id,
  e.entry_date as day,
  count(e.id)                                        as entries,
  coalesce(sum(e.amount), 0)                         as billed,
  coalesce(sum(case when e.mode = 'cash' then e.amount else 0 end), 0) as cash,
  coalesce(sum(case when e.mode = 'upi' then e.amount else 0 end), 0)  as online,
  coalesce(sum(e.amount - e.paid), 0)                as pending
from public.tw_entries e group by e.household_id, e.entry_date;

-- ─────────────────────────────────────────────────────────────
--  5) सुरक्षा (RLS) — anon भी चल सके, पर पढ़ने/लिखने का नियम साफ़
-- ─────────────────────────────────────────────────────────────

-- "क्या यह घर मेरा है?" — लॉगइन सदस्य हाँ, anon सिर्फ़ डिफ़ॉल्ट घर
create or replace function public.tw_allowed(h uuid) returns boolean
language sql stable security definer set search_path = public as $tw$
  select h = public.tw_home()
      or exists (
        select 1 from public.tw_members m
        where m.user_id = auth.uid() and m.household_id = h
      );
$tw$;

do $tw$
declare t text;
begin
  foreach t in array array[
    'tw_farmers','tw_seasons','tw_rates','tw_entries','tw_payments',
    'tw_openings','tw_expenses','tw_drivers','tw_attendance',
    'tw_salary_payments','tw_bookings','tw_settings','tw_rows'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('drop policy if exists %I_update on public.%I', t, t);
    execute format(
      'create policy %I_read on public.%I for select to anon, authenticated using (public.tw_allowed(household_id))',
      t, t);
    execute format(
      'create policy %I_write on public.%I for insert to anon, authenticated with check (public.tw_allowed(household_id))',
      t, t);
    execute format(
      'create policy %I_update on public.%I for update to anon, authenticated using (public.tw_allowed(household_id)) with check (public.tw_allowed(household_id))',
      t, t);
  end loop;
  -- tw_payment_allocations में household_id है ही
  execute 'alter table public.tw_payment_allocations enable row level security';
  execute 'drop policy if exists tw_alloc_read on public.tw_payment_allocations';
  execute 'drop policy if exists tw_alloc_write on public.tw_payment_allocations';
  execute 'drop policy if exists tw_alloc_update on public.tw_payment_allocations';
  execute 'create policy tw_alloc_read on public.tw_payment_allocations for select to anon, authenticated using (public.tw_allowed(household_id))';
  execute 'create policy tw_alloc_write on public.tw_payment_allocations for insert to anon, authenticated with check (public.tw_allowed(household_id))';
  execute 'create policy tw_alloc_update on public.tw_payment_allocations for update to anon, authenticated using (public.tw_allowed(household_id)) with check (public.tw_allowed(household_id))';
  -- घर और सदस्य
  execute 'alter table public.tw_households enable row level security';
  execute 'alter table public.tw_members enable row level security';
  execute 'drop policy if exists tw_members_read on public.tw_members';
  execute 'drop policy if exists tw_members_write on public.tw_members';
  execute 'create policy tw_members_read on public.tw_members for select to anon, authenticated using (user_id = auth.uid() or public.tw_allowed(household_id))';
  execute 'create policy tw_members_write on public.tw_members for insert to anon, authenticated with check (public.tw_allowed(household_id))';
  -- ❌ कोई delete नीति नहीं — डेटा कभी delete नहीं होगा ✅
  raise notice 'OK: rls';
exception when others then
  raise notice 'FAIL rls: %', sqlerrm;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  6) GRANT (यही पहले छूटा था — permission denied का असली कारण)
-- ─────────────────────────────────────────────────────────────
do $tw$
begin
  -- RLS के लिए auth.uid() पढ़ना ज़रूरी है (Supabase पर डिफ़ॉल्ट है, पर पक्का कर लेते हैं)
  grant usage on schema auth to anon, authenticated, service_role;
  raise notice 'OK: auth schema usage';
exception when others then
  raise notice 'FAIL auth usage: %', sqlerrm;
end $tw$;

do $tw$
begin
  grant usage on schema public to anon, authenticated, service_role;
  grant select, insert, update on all tables in schema public to anon, authenticated, service_role;
  grant usage, select on all sequences in schema public to anon, authenticated, service_role;
  -- नई टेबल बनने पर भी अपने-आप अनुमति मिले
  alter default privileges in schema public grant select, insert, update on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant usage, select on sequences to anon, authenticated, service_role;
  raise notice 'OK: grants';
exception when others then
  raise notice 'FAIL grants: %', sqlerrm;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  7) Realtime — ऐप में डेटा आते ही अपने-आप दिखे (बिना रीफ़्रेश)
-- ─────────────────────────────────────────────────────────────
do $tw$
declare t text;
begin
  foreach t in array array[
    'tw_entries','tw_farmers','tw_payments','tw_openings','tw_expenses','tw_bookings'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then
      null;   -- पहले से है तो चल जाएगा
    end;
  end loop;
  raise notice 'OK: realtime';
exception when others then
  raise notice 'FAIL realtime: %', sqlerrm;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  8) फ़ोटो/कागज़ात के लिए Storage बकेट (खेत की फ़ोटो, रसीद)
-- ─────────────────────────────────────────────────────────────
do $tw$
begin
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('khet-photos', 'khet-photos', false, 10485760)
  on conflict (id) do nothing;
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('receipts', 'receipts', false, 10485760)
  on conflict (id) do nothing;
  raise notice 'OK: storage buckets';
exception when others then
  raise notice 'FAIL storage: %', sqlerrm;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  9) रात में अपने-आप हिसाब दोबारा गिनना (pg_cron) — 2 बजे
-- ─────────────────────────────────────────────────────────────
do $tw$
begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron नहीं मिला (ठीक है — गिनती हर बार भी हो जाती है): %', sqlerrm;
end $tw$;

do $tw$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tw-nightly-ledger', '17 2 * * *', $cmd$
      select public.tw_recompute_ledger();
    $cmd$);
  end if;
  raise notice 'OK: cron';
exception when others then
  raise notice 'FAIL cron: %', sqlerrm;
end $tw$;

-- रात में चलने वाला हिसाब-गिनती
create or replace function public.tw_recompute_ledger() returns jsonb
language plpgsql as $tw$
declare
  e_count int;
  f_count int;
  p_count int;
  stale   int;
begin
  select count(*) into e_count from public.tw_entries;
  select count(*) into f_count from public.tw_farmers;
  select count(*) into p_count from public.tw_payments;

  -- हर एंट्री का paid, FIFO बँटवारे के हिसाब से ठीक करो
  update public.tw_entries e
  set paid = coalesce(a.paid_alloc, 0)
  from (select entry_id, sum(amount) as paid_alloc
        from public.tw_payment_allocations group by entry_id) a
  where a.entry_id = e.id and e.paid is distinct from a.paid_alloc;

  insert into public.tw_sync_log (tbl, row_id, note)
  values ('recompute', 'nightly',
          format('entries=%s farmers=%s payments=%s', e_count, f_count, p_count));

  return jsonb_build_object('entries', e_count, 'farmers', f_count,
                            'payments', p_count, 'at', now());
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  10) FIFO बँटवारा — भुगतान डालते ही पुरानी एंट्री से शुरू करो
--     (पापा के पन्ने से आई एंट्री भी इसी नियम से चलेगी)
-- ─────────────────────────────────────────────────────────────
create or replace function public.tw_allocate_payment(
  p_payment_id text,
  p_farmer_id  text,
  p_amount     numeric
) returns void
language plpgsql as $tw$
declare
  v_left numeric := p_amount;
  r record;
  v_alloc numeric;
begin
  -- 1) पिछला बकाया (opening) पहले
  for r in
    select o.id, (o.amount - o.paid) as due
    from public.tw_openings o
    where o.farmer_id = p_farmer_id and o.amount - o.paid > 0.01
    order by o.created_at
  loop
    exit when v_left <= 0.01;
    v_alloc := least(v_left, r.due);
    update public.tw_openings set paid = paid + v_alloc where id = r.id;
    v_left := v_left - v_alloc;
  end loop;

  -- 2) फिर सबसे पुरानी डायरी एंट्री (FIFO)
  for r in
    select e.id, (e.amount - e.paid) as due
    from public.tw_entries e
    where e.farmer_id = p_farmer_id and e.amount - e.paid > 0.01
    order by e.entry_date, coalesce(e.seq, 0)
  loop
    exit when v_left <= 0.01;
    v_alloc := least(v_left, r.due);
    insert into public.tw_payment_allocations (payment_id, entry_id, amount)
    values (p_payment_id, r.id, v_alloc)
    on conflict (payment_id, entry_id) do update set amount = excluded.amount;
    update public.tw_entries set paid = paid + v_alloc where id = r.id;
    v_left := v_left - v_alloc;
  end loop;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  11) एंट्री डालते ही बिल/दर अपने-आप निकले
-- ─────────────────────────────────────────────────────────────
create or replace function public.tw_entry_calc() returns trigger
language plpgsql as $tw$
declare
  v_rate numeric;
begin
  -- लागू दर: हाथ की दर हो तो वही, नहीं तो रेट कार्ड से
  v_rate := coalesce(new.rate_manual, 0);
  if v_rate = 0 and new.impl_id is not null and new.unit is not null then
    select r.rate into v_rate from public.tw_rates r
    where r.household_id = new.household_id
      and r.impl_id = new.impl_id and r.unit = new.unit
    limit 1;
  end if;
  new.rate_applied := coalesce(v_rate, 0);
  if new.amount is null or new.amount = 0 then
    new.amount := round(coalesce(new.qty, 0) * new.rate_applied, 2);
  end if;
  return new;
end $tw$;

do $tw$
begin
  drop trigger if exists tw_entries_calc on public.tw_entries;
  create trigger tw_entries_calc before insert or update of qty, rate_manual, impl_id, unit on public.tw_entries
    for each row execute function public.tw_entry_calc();
  raise notice 'OK: entry calc trigger';
exception when others then
  raise notice 'FAIL entry calc: %', sqlerrm;
end $tw$;

-- ─────────────────────────────────────────────────────────────
--  12) अंतिम जाँच — यह चलाकर देखें
--     households=1, tables=13, anon_read=true आना चाहिए ✅
-- ─────────────────────────────────────────────────────────────
select
  (select count(1) from public.tw_households) as households,
  (select count(1) from information_schema.tables
     where table_schema = 'public' and table_name like 'tw\_%') as tables,
  (select count(1) from pg_policies where tablename = 'tw_entries') as entry_policies,
  has_table_privilege('anon', 'public.tw_entries', 'select') as anon_read,
  has_table_privilege('anon', 'public.tw_entries', 'insert') as anon_write,
  has_table_privilege('anon', 'public.tw_farmers', 'select') as anon_read_farmers;

-- ------------------------------------------------------------
--  सुरक्षा नोट:
--  ऊपर anon को लिखने की अनुमति है ताकि ऐप "बिना कुछ किए" काम करे।
--  पापा के पन्ने को सुरक्षित करने के लिए:
--    1) Supabase → Authentication → Sign In / Providers → Anonymous → ON
--    2) tw_members में लॉगइन सदस्य जोड़ें (user_id + household_id)
--  फिर RLS अपने-आप लॉगइन सदस्यों को घर का डेटा दिखाएगा ✅
-- ------------------------------------------------------------

/* Permanent farmer deletion: keep in sync with farmer-deletion-guard.sql. */
/* =============================================================
   TRACTOR WALA — permanent farmer deletion write guard
   -------------------------------------------------------------
   Existing installation: Supabase → SQL Editor → paste this whole
   file → Run. It is idempotent and does not delete any existing row.

   Updated clients hide rows matched by `deletions` tombstones. This
   guard also rejects a late INSERT/UPDATE from an old entry page,
   old app, or Edge Function after its cached farmer list became stale.
   Direct deleted/captured IDs always remain blocked. A same-name ID
   is allowed only with positive createdAt/deletedAt proof and
   createdAt >= deletedAt; missing timestamps never prove freshness.
   ============================================================= */

/* Numeric milliseconds and ISO timestamps are both accepted. Numeric
   zero/blank/invalid values return 0; in particular '0' is never parsed
   as a date. This helper is stable because timestamptz casts depend on
   the session timezone. */
create or replace function public.tw_deletion_epoch_ms(v text)
returns numeric
language plpgsql
stable
set search_path = public, pg_temp
as $helper$
declare
  n numeric;
  t timestamptz;
begin
  if v is null or btrim(v) = '' then return 0; end if;
  v := btrim(v);
  if v ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)$' then
    begin
      n := v::numeric;
    exception when others then
      return 0;
    end;
    return case when n > 0 then n else 0 end;
  end if;
  begin
    t := v::timestamptz;
    return case
      when extract(epoch from t) > 0 then extract(epoch from t) * 1000
      else 0
    end;
  exception when others then
    return 0;
  end;
end;
$helper$;

create or replace function public.tw_normalized_name(v text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $helper$
  select lower(regexp_replace(btrim(coalesce(v, '')), '[[:space:]]+', ' ', 'g'))
$helper$;

create or replace function public.tw_farmer_deletion_guard() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $guard$
declare
  v_table text;
  v_row_id text := '';
  v_farmer_id text := '';
  v_payment_id text := '';
  v_entry_id text := '';
  v_name text := '';
  v_created numeric := 0;
  v_lookup_name text;
  v_lookup_created numeric := 0;
  v_marker record;
  v_marker_name text;
  v_candidate_name text;
  v_deleted numeric;
  v_hit boolean;
begin
  if TG_TABLE_NAME = 'tw_rows' then
    v_table := case NEW.tbl
      when 'entries' then 'diary'
      when 'field' then 'fields'
      else NEW.tbl
    end;
    v_row_id := coalesce(NEW.data->>'id', '');
    if v_table = 'farmers' then
      v_farmer_id := v_row_id;
      v_name := coalesce(NEW.data->>'name', '');
      v_created := public.tw_deletion_epoch_ms(
        coalesce(NEW.data->>'createdAt', NEW.data->>'created_at', '')
      );
    else
      v_farmer_id := coalesce(NEW.data->>'farmerId', NEW.data->>'farmer_id', '');
      v_name := coalesce(NEW.data->>'farmerName', NEW.data->>'farmer', '');
      v_created := public.tw_deletion_epoch_ms(
        coalesce(NEW.data->>'farmerCreatedAt', NEW.data->>'farmer_created_at', '')
      );
    end if;
  elsif TG_TABLE_NAME = 'tw_payment_allocations' then
    v_table := 'allocations';
    v_payment_id := NEW.payment_id::text;
    v_entry_id := NEW.entry_id::text;
    /* Resolve the farmer through the payment first, then the entry. Every
       lookup is household-scoped because this function is SECURITY DEFINER. */
    select p.farmer_id::text, f.name,
           coalesce(extract(epoch from f.created_at) * 1000, 0)
      into v_farmer_id, v_lookup_name, v_lookup_created
      from public.tw_payments p
      left join public.tw_farmers f
        on f.id = p.farmer_id and f.household_id = p.household_id
     where p.id = NEW.payment_id and p.household_id = NEW.household_id
     limit 1;
    if v_farmer_id is null or v_farmer_id = '' then
      select e.farmer_id::text, f.name,
             coalesce(extract(epoch from f.created_at) * 1000, 0)
        into v_farmer_id, v_lookup_name, v_lookup_created
        from public.tw_entries e
        left join public.tw_farmers f
          on f.id = e.farmer_id and f.household_id = e.household_id
       where e.id = NEW.entry_id and e.household_id = NEW.household_id
       limit 1;
    end if;
    v_farmer_id := coalesce(v_farmer_id, '');
    v_name := coalesce(v_lookup_name, '');
    v_created := coalesce(v_lookup_created, 0);
  else
    v_row_id := NEW.id::text;
    v_table := case TG_TABLE_NAME
      when 'tw_farmers' then 'farmers'
      when 'tw_entries' then 'diary'
      when 'tw_payments' then 'payments'
      when 'tw_openings' then 'opening'
      when 'tw_bookings' then 'bookings'
      else ''
    end;
    if TG_TABLE_NAME = 'tw_farmers' then
      v_farmer_id := NEW.id::text;
      v_name := coalesce(NEW.name, '');
      v_created := coalesce(extract(epoch from NEW.created_at) * 1000, 0);
    else
      v_farmer_id := coalesce(NEW.farmer_id::text, '');
      select f.name, coalesce(extract(epoch from f.created_at) * 1000, 0)
        into v_lookup_name, v_lookup_created
        from public.tw_farmers f
       where f.id = v_farmer_id and f.household_id = NEW.household_id
       limit 1;
      v_name := coalesce(v_lookup_name, NEW.raw->>'farmerName', NEW.raw->>'farmer', '');
      v_created := coalesce(v_lookup_created, 0);
      if v_created = 0 then
        v_created := public.tw_deletion_epoch_ms(
          coalesce(NEW.raw->>'farmerCreatedAt', NEW.raw->>'farmer_created_at', '')
        );
      end if;
    end if;
  end if;

  /* Tombstones must always propagate; unrelated tables keep old behavior. */
  if v_table = 'deletions' then return NEW; end if;
  if v_table not in ('farmers', 'fields', 'diary', 'payments', 'opening', 'bookings', 'allocations') then
    return NEW;
  end if;

  /* Generic linked rows can carry their own proof, or inherit it from the
     mirrored/relational farmer. Never use the linked row's updatedAt. */
  if TG_TABLE_NAME = 'tw_rows' and v_table <> 'farmers' and v_farmer_id <> '' then
    select f.data->>'name',
           public.tw_deletion_epoch_ms(coalesce(f.data->>'createdAt', f.data->>'created_at', ''))
      into v_lookup_name, v_lookup_created
      from public.tw_rows f
     where f.household_id = NEW.household_id
       and f.tbl = 'farmers'
       and f.data->>'id' = v_farmer_id
     order by f.updated_at desc
     limit 1;
    if v_lookup_name is not null then
      if btrim(v_name) = '' then v_name := v_lookup_name; end if;
      if v_created = 0 then v_created := v_lookup_created; end if;
    end if;
    if v_created = 0 then
      select coalesce(extract(epoch from f.created_at) * 1000, 0)
        into v_lookup_created
        from public.tw_farmers f
       where f.id = v_farmer_id and f.household_id = NEW.household_id
       limit 1;
      v_created := coalesce(v_lookup_created, 0);
      if btrim(v_name) = '' then
        select f.name into v_lookup_name
          from public.tw_farmers f
         where f.id = v_farmer_id and f.household_id = NEW.household_id
         limit 1;
        v_name := coalesce(v_lookup_name, v_name);
      end if;
    end if;
  end if;

  for v_marker in
    select r.data
      from public.tw_rows r
     where r.household_id = NEW.household_id
       and r.tbl = 'deletions'
  loop
    v_deleted := public.tw_deletion_epoch_ms(v_marker.data->>'deletedAt');
    v_hit := false;

    /* Direct farmer IDs and captured row IDs are never revived, even if a
       caller supplies a new timestamp. */
    if v_farmer_id <> '' and (
      v_marker.data->>'farmerId' = v_farmer_id
      or v_marker.data->'farmerIds' ? v_farmer_id
    ) then
      v_hit := true;
    end if;

    if v_table = 'allocations' then
      if (v_payment_id <> '' and v_marker.data->'rows'->'payments' ? v_payment_id)
         or (v_entry_id <> '' and (
           v_marker.data->'rows'->'diary' ? v_entry_id
           or v_marker.data->'rows'->'entries' ? v_entry_id
         )) then
        v_hit := true;
      end if;
    elsif v_row_id <> '' and (
      v_marker.data->'rows'->v_table ? v_row_id
      or (v_table = 'diary' and v_marker.data->'rows'->'entries' ? v_row_id)
    ) then
      v_hit := true;
    end if;

    /* Same-name fallback is only for IDs not explicitly captured above.
       Fresh proof belongs to the farmer, not to a linked row's updatedAt. */
    if not v_hit then
      v_marker_name := case
        when public.tw_normalized_name(v_marker.data->>'nameKey') <> ''
          then public.tw_normalized_name(v_marker.data->>'nameKey')
        else public.tw_normalized_name(v_marker.data->>'name')
      end;
      v_candidate_name := public.tw_normalized_name(v_name);
      if v_marker_name <> '' and v_candidate_name = v_marker_name then
        if not (v_deleted > 0 and v_created > 0 and v_created >= v_deleted) then
          v_hit := true;
        end if;
      end if;
    end if;

    if v_hit then
      raise exception 'TRACTOR_WALA_DELETED_FARMER: किसान या पंक्ति मिटाई जा चुकी है'
        using errcode = 'P0001';
    end if;
  end loop;

  return NEW;
end;
$guard$;

/* Keep the file runnable in a plain PostgreSQL test database as well as
   Supabase, where these roles exist. Trigger functions are not public RPCs. */
do $privileges$
declare
  p record;
  r text;
begin
  for p in
    select pr.proname, pg_get_function_identity_arguments(pr.oid) as args
      from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
     where n.nspname = 'public'
       and pr.proname in (
         'tw_deletion_epoch_ms', 'tw_normalized_name', 'tw_farmer_deletion_guard'
       )
  loop
    execute format('revoke execute on function public.%I(%s) from public', p.proname, p.args);
    foreach r in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = r) then
        execute format('revoke execute on function public.%I(%s) from %I', p.proname, p.args, r);
      end if;
    end loop;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%I(%s) to service_role', p.proname, p.args);
    end if;
  end loop;
end;
$privileges$;

/* Install on both the generic sync table and the relational tables used
   by Edge Functions. Missing optional tables are skipped; tw_rows and its
   household column are required for a fail-closed guard. */
do $trigger$
declare
  t text;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tw_rows'
      and column_name = 'household_id'
  ) then
    raise exception 'tw_rows.household_id missing — पहले supabase/schema.sql चलाएँ';
  end if;

  foreach t in array array[
    'tw_rows', 'tw_farmers', 'tw_entries',
    'tw_payments', 'tw_openings', 'tw_bookings', 'tw_payment_allocations'
  ] loop
    if exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = t and c.relkind = 'r'
    ) then
      execute format('drop trigger if exists tw_farmer_deletion_guard on public.%I', t);
      execute format(
        'create trigger tw_farmer_deletion_guard before insert or update on public.%I '
        || 'for each row execute function public.tw_farmer_deletion_guard()', t
      );
    end if;
  end loop;
  raise notice 'OK: permanent farmer deletion write guard';
end;
$trigger$;
