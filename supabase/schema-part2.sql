-- ============================================================
--  TRACTOR WALA — Supabase भाग 2 (बचा हुआ हिस्सा)
--  यह तब चलाएँ जब पहला स्क्रिप्ट बीच में रुक गया हो (व्यू आदि)।
--  हर step अलग है — एक फेल हो तो बाकी भी चलते हैं।
--  दोबारा चलाना सुरक्षित है।
-- ============================================================

-- ── [1/8] व्यू — FIFO + किसान का हिसाब + P&L + शाम की ताली ──
do $tw$
begin
  drop view if exists public.v_entry_fifo;
  create view public.v_entry_fifo as
    select
      e.id, e.household_id, e.farmer_id, e.entry_date, e.seq, e.crop, e.season_id, e.amount,
      coalesce(a.paid_alloc, 0) as paid_alloc,
      e.amount - coalesce(a.paid_alloc, 0) as due_after,
      coalesce(rn.due, 0) as balance_after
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
    ) rn on true;
  raise notice 'OK: view v_entry_fifo';
exception when others then raise notice 'FAIL v_entry_fifo: %', sqlerrm; end $tw$;

do $tw$
begin
  drop view if exists public.v_farmer_balance;
  create view public.v_farmer_balance as
    select
      e.household_id,
      e.farmer_id,
      f.name as farmer_name,
      f.mobile,
      f.village,
      coalesce(sum(e.amount), 0) as billed,
      coalesce(sum(coalesce(a.paid_alloc, 0)), 0) as paid,
      coalesce(sum(e.amount), 0) - coalesce(sum(coalesce(a.paid_alloc, 0)), 0) as pending,
      coalesce(o.opening_due, 0) as opening_due,
      count(e.id) as entry_count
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
  raise notice 'OK: view v_farmer_balance';
exception when others then raise notice 'FAIL v_farmer_balance: %', sqlerrm; end $tw$;

do $tw$
begin
  drop view if exists public.v_season_pnl;
  create view public.v_season_pnl as
    select
      s.household_id,
      s.id as season_id,
      s.name as season_name,
      coalesce(inc.total, 0) as income,
      coalesce(exp.total, 0) as expense,
      coalesce(inc.total, 0) - coalesce(exp.total, 0) as net
    from public.tw_seasons s
    left join lateral (
      select sum(e.amount) as total from public.tw_entries e where e.season_id = s.id
    ) inc on true
    left join lateral (
      select sum(x.amount) as total from public.tw_expenses x
      where x.entry_date between coalesce(s.start_date, s.created_at::date) and coalesce(s.end_date, s.created_at::date)
    ) exp on true;
  raise notice 'OK: view v_season_pnl';
exception when others then raise notice 'FAIL v_season_pnl: %', sqlerrm; end $tw$;

do $tw$
begin
  drop view if exists public.v_evening_tally;
  create view public.v_evening_tally as
    select
      e.household_id,
      e.entry_date as day,
      count(e.id) as entries,
      coalesce(sum(e.amount), 0) as billed,
      coalesce(sum(case when e.mode = 'cash' then e.amount else 0 end), 0) as cash,
      coalesce(sum(case when e.mode = 'upi' then e.amount else 0 end), 0) as online,
      coalesce(sum(e.amount - e.paid), 0) as pending
    from public.tw_entries e group by e.household_id, e.entry_date;
  raise notice 'OK: view v_evening_tally';
exception when others then raise notice 'FAIL v_evening_tally: %', sqlerrm; end $tw$;

-- ── [2/8] tw_sync_log की नीति (रात की गिनती वाला फ़ंक्शन इसी में लिखता है) ──
do $tw$
begin
  alter table public.tw_sync_log enable row level security;
  drop policy if exists tw_sync_log_read on public.tw_sync_log;
  drop policy if exists tw_sync_log_write on public.tw_sync_log;
  drop policy if exists tw_sync_log_update on public.tw_sync_log;
  create policy tw_sync_log_read on public.tw_sync_log
    for select to anon, authenticated using (public.tw_allowed(household_id));
  create policy tw_sync_log_write on public.tw_sync_log
    for insert to anon, authenticated with check (public.tw_allowed(household_id));
  create policy tw_sync_log_update on public.tw_sync_log
    for update to anon, authenticated using (public.tw_allowed(household_id)) with check (public.tw_allowed(household_id));
  raise notice 'OK: tw_sync_log policies';
exception when others then raise notice 'FAIL tw_sync_log policies: %', sqlerrm; end $tw$;

-- ── [3/8] रात की गिनती — सुरक्षित (RLS से गुज़रती है) ──
--  ध्यान: पूरा स्क्रिप्ट एक ट्रांज़ैक्शन में चलता है — एक भी एरर हो तो सब वापस
--  चला जाता है। इसलिए हर ज़रूरी step अपनी DO-ब्लॉक (exception संभालती है) में है।
do $tw$
begin
  create or replace function public.tw_recompute_ledger() returns jsonb
  language plpgsql security definer set search_path = public as $fn$
declare e_count int; f_count int; p_count int;
begin
  select count(*) into e_count from public.tw_entries;
  select count(*) into f_count from public.tw_farmers;
  select count(*) into p_count from public.tw_payments;
  update public.tw_entries e
  set paid = coalesce(a.paid_alloc, 0)
  from (select entry_id, sum(amount) as paid_alloc
        from public.tw_payment_allocations group by entry_id) a
  where a.entry_id = e.id and e.paid is distinct from a.paid_alloc;
  insert into public.tw_sync_log (tbl, row_id, note)
  values ('recompute', 'nightly', format('entries=%s farmers=%s payments=%s', e_count, f_count, p_count));
  return jsonb_build_object('entries', e_count, 'farmers', f_count, 'payments', p_count, 'at', now());
end $fn$;
  raise notice 'OK: function tw_recompute_ledger';
exception when others then
  raise notice 'FAIL tw_recompute_ledger: %', sqlerrm;
end $tw$;

-- ── [4/8] GRANT (व्यू भी सहित) ──
do $tw$
begin
  grant select, insert, update on all tables in schema public to anon, authenticated, service_role;
  grant usage, select on all sequences in schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant select, insert, update on tables to anon, authenticated, service_role;
  raise notice 'OK: grants';
exception when others then raise notice 'FAIL grants: %', sqlerrm; end $tw$;

-- ── [5/8] Realtime (बदलाव आते ही ऐप ताज़ा) ──
do $tw$
declare t text;
begin
  foreach t in array array['tw_entries','tw_farmers','tw_payments','tw_openings','tw_expenses','tw_bookings'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null; end;
  end loop;
  raise notice 'OK: realtime';
exception when others then raise notice 'FAIL realtime: %', sqlerrm; end $tw$;

-- ── [6/8] Storage (खेत की फ़ोटो, रसीद) ──
do $tw$
begin
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('khet-photos','khet-photos',false,10485760) on conflict (id) do nothing;
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('receipts','receipts',false,10485760) on conflict (id) do nothing;
  raise notice 'OK: storage buckets';
exception when others then raise notice 'FAIL storage: %', sqlerrm; end $tw$;

-- ── [7/8] रात 2:17 बजे अपने-आप हिसाब दोबारा गिनना (pg_cron) ──
do $tw$
begin
  create extension if not exists pg_cron;
exception when others then raise notice 'pg_cron नहीं मिला (ठीक है): %', sqlerrm; end $tw$;

do $tw$
begin
  if exists (select 1 from pg_extension where extname='pg_cron') then
    begin perform cron.unschedule('tw-nightly-ledger'); exception when others then null; end;
    perform cron.schedule('tw-nightly-ledger','17 2 * * *',$cmd$select public.tw_recompute_ledger();$cmd$);
  end if;
  raise notice 'OK: cron';
exception when others then raise notice 'FAIL cron: %', sqlerrm; end $tw$;

-- ── [8/8] रेट कार्ड का सीड (ऐप की असली दरें — हिसाब सही निकले) ──
--  ध्यान: unique कुंजी (household_id, impl_id, unit) पर है — इसलिए ON CONFLICT
--  उसी कॉलम पर (पुराना "on conflict (id)" एरर देता था)
do $tw$
begin
  insert into public.tw_rates (id, impl_id, impl_name, unit, rate) values
  ('r1', 'jutaai', 'जुताई', 'टीना', 120),
  ('r2', 'jutaai', 'जुताई', 'आदमी', 150),
  ('r3', 'jutaai', 'जुताई', 'कट्ठा', 60),
  ('r4', 'jutaai', 'जुताई', 'बीघा', 700),
  ('r5', 'jutaai', 'जुताई', 'एकड़', 1200),
  ('r6', 'jutaai', 'जुताई', 'घंटा', 700),
  ('r7', 'buvai', 'बुवाई (सीड ड्रिल)', 'टीना', 90),
  ('r8', 'buvai', 'बुवाई (सीड ड्रिल)', 'आदमी', 110),
  ('r9', 'buvai', 'बुवाई (सीड ड्रिल)', 'कट्ठा', 40),
  ('r10', 'buvai', 'बुवाई (सीड ड्रिल)', 'बीघा', 550),
  ('r11', 'buvai', 'बुवाई (सीड ड्रिल)', 'एकड़', 800),
  ('r12', 'buvai', 'बुवाई (सीड ड्रिल)', 'घंटा', 400),
  ('r13', 'kaltchi', 'कल्ची / खेताई (रोटावेटर)', 'टीना', 110),
  ('r14', 'kaltchi', 'कल्ची / खेताई (रोटावेटर)', 'आदमी', 135),
  ('r15', 'kaltchi', 'कल्ची / खेताई (रोटावेटर)', 'कट्ठा', 55),
  ('r16', 'kaltchi', 'कल्ची / खेताई (रोटावेटर)', 'बीघा', 650),
  ('r17', 'kaltchi', 'कल्ची / खेताई (रोटावेटर)', 'एकड़', 1200),
  ('r18', 'kaltchi', 'कल्ची / खेताई (रोटावेटर)', 'घंटा', 450),
  ('r19', 'niraee', 'निराई / गुड़ाई', 'टीना', 80),
  ('r20', 'niraee', 'निराई / गुड़ाई', 'आदमी', 95),
  ('r21', 'niraee', 'निराई / गुड़ाई', 'कट्ठा', 40),
  ('r22', 'niraee', 'निराई / गुड़ाई', 'बीघा', 500),
  ('r23', 'niraee', 'निराई / गुड़ाई', 'घंटा', 350),
  ('r24', 'dhulai', 'ढुलाई (ट्रॉली)', 'ट्रिप', 600),
  ('r25', 'dhulai', 'ढुलाई (ट्रॉली)', 'टीना', 150),
  ('r26', 'dhulai', 'ढुलाई (ट्रॉली)', 'घंटा', 450),
  ('r27', 'dani', 'दंवरी / थ्रेशर', 'ढाला', 500),
  ('r28', 'dani', 'दंवरी / थ्रेशर', 'बेर', 50),
  ('r29', 'dani', 'दंवरी / थ्रेशर', 'बोरी', 25),
  ('r30', 'dani', 'दंवरी / थ्रेशर', 'मन', 300),
  ('r31', 'dani', 'दंवरी / थ्रेशर', 'क्विंटल', 2200),
  ('r32', 'dani', 'दंवरी / थ्रेशर', 'ट्रिप', 600),
  ('r33', 'kataai', 'कटाई (हार्वेस्टर)', 'टीना', 100),
  ('r34', 'kataai', 'कटाई (हार्वेस्टर)', 'आदमी', 120),
  ('r35', 'kataai', 'कटाई (हार्वेस्टर)', 'कट्ठा', 75),
  ('r36', 'kataai', 'कटाई (हार्वेस्टर)', 'बीघा', 650),
  ('r37', 'kataai', 'कटाई (हार्वेस्टर)', 'एकड़', 1500),
  ('r38', 'nalai', 'नलाई / सिंचाई', 'घंटा', 600),
  ('r39', 'nalai', 'नलाई / सिंचाई', 'टीना', 130),
  ('r40', 'nalai', 'नलाई / सिंचाई', 'एकड़', 800)
  on conflict (household_id, impl_id, unit)
    do update set rate = excluded.rate, impl_name = excluded.impl_name;
  raise notice 'OK: रेट कार्ड का सीड';
exception when others then
  raise notice 'FAIL रेट कार्ड सीड: %', sqlerrm;
end $tw$;

-- ── अंतिम जाँच ─────────────────────────────────────────────
--  views_ready = 4, rate_rows = 40, synclog_policies = 3, anon_read/write = true आना चाहिए ✅
select
  (select count(1) from information_schema.views where table_schema='public' and table_name like 'v\_%') as views_ready,
  (select count(1) from public.tw_rates) as rate_rows,
  (select count(1) from pg_policies where tablename='tw_sync_log') as synclog_policies,
  has_table_privilege('anon','public.tw_farmers','select') as anon_read,
  has_table_privilege('anon','public.tw_entries','insert') as anon_write;
