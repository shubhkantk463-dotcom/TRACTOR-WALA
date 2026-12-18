/* =============================================================
   TRACTOR WALA — एक पेस्ट में सब (बेचने से पहले का सर्वर-सफ़ाई)
   ------------------------------------------------------------
   कब चलाना है: Supabase → SQL Editor → New query → यह पूरी फ़ाइल
   पेस्ट → Run (एक बार)।

   ⚠️ Run करने से पहले नीचे 'OWNER_EMAIL_YAHAN_DALEN' की जगह अपना
   Gmail डाल दें (वही पहला सदस्य/मालिक बनेगा)।

   यह फ़ाइल दो काम करती है:
     (1) नमूना डेटा पार्क करके साफ़ करती है
         — tw_rows, tw_farmers, tw_entries, tw_payments, tw_openings,
           tw_bookings, tw_attendance, tw_salary_payments, tw_drivers,
           tw_sync_log
         — रेट कार्ड (tw_rates), PIN/सेटिंग (tw_settings) और सीज़न बने रहते हैं
         — साफ़ हुआ डेटा tw_sample_backup_2026_12 टेबल में पार्क होता है
           (मिटा नहीं — ज़रूरत पड़ने पर वहाँ से लाया जा सकता है)
     (2) निजी परिवार मोड चालू करती है (RLS + grant + फ़ंक्शन लॉकडाउन)
         = private-mode.sql जैसा ही

   इसके बाद ऐप अपने आप Gmail लॉगिन-गेट लगा लेगा (config.js बदलने की
   ज़रूरत नहीं)।
   ============================================================= */

/* ── 0) नमूना डेटा — पहले पार्क (बैकअप), फिर साफ़ ───────────────────
   क्रम ज़रूरी है: पहले बच्चे (एंट्री/भुगतान), फिर माँ (किसान) — वरना
   foreign key रोक देता है। हर टेबल अलग-अलग क्लियर होती है, इसलिए
   एक में दिक्कत आए तो बाकी की डेटा फिर भी साफ़ हो जाती है। */
create table if not exists public.tw_sample_backup_2026_12 (
  id         bigserial primary key,
  tbl        text not null,
  row_id     text,
  row_data   jsonb,
  moved_at   timestamptz not null default now()
);

do $tw$
declare t text; c bigint := 0; n bigint := 0;
begin
  /* ---- 1) पार्क (सब टेबल, बस कॉपी) ---- */
  foreach t in array array[
    'tw_rows','tw_farmers','tw_entries','tw_payments','tw_openings',
    'tw_payment_allocations','tw_bookings','tw_attendance',
    'tw_salary_payments','tw_drivers','tw_sync_log'
  ] loop
    if exists (select 1 from pg_class cl join pg_namespace ns on ns.oid = cl.relnamespace
               where ns.nspname = 'public' and cl.relname = t and cl.relkind = 'r') then
      begin
        execute format(
          'insert into public.tw_sample_backup_2026_12 (tbl, row_id, row_data)
             select %L, x.id::text, to_jsonb(x) from public.%I x', t, t);
      exception when others then
        raise notice 'park % नहीं हुआ: %', t, sqlerrm;
      end;
    end if;
  end loop;

  /* ---- 2) साफ़ — पहले बच्चे, फिर माँ ---- */
  foreach t in array array[
    'tw_payment_allocations','tw_entries','tw_payments','tw_openings','tw_bookings',
    'tw_attendance','tw_salary_payments','tw_drivers','tw_farmers',
    'tw_rows','tw_sync_log'
  ] loop
    if exists (select 1 from pg_class cl join pg_namespace ns on ns.oid = cl.relnamespace
               where ns.nspname = 'public' and cl.relname = t and cl.relkind = 'r') then
      begin
        execute format('delete from public.%I', t);
      exception when others then
        raise notice 'skip % (FK/अन्य कारण): %', t, sqlerrm;
      end;
    end if;
  end loop;

  select count(*) into n from public.tw_sample_backup_2026_12;
  raise notice 'OK: नमूना डेटा साफ़ — % पंक्तियाँ tw_sample_backup_2026_12 में पार्क (रेट कार्ड + PIN बने रहे)', n;
exception when others then
  raise notice 'FAIL डेटा साफ़ी: %', sqlerrm;
end $tw$;

/* =============================================================
   TRACTOR WALA — निजी परिवार मोड (private mode) — HARDENED
   ------------------------------------------------------------
   कब चलाना है: Supabase → SQL Editor → New query → यह पूरी फ़ाइल
   पेस्ट → Run (एक बार)।

   ⚠️ Run करने से पहले नीचे 'OWNER_EMAIL_YAHAN_DALEN' की जगह अपना
   Gmail डाल दें (वही पहला सदस्य/मालिक बनेगा)।

   इसके बाद:
     • बिना लॉगिन कोई डेटा नहीं देख सकता (RLS + व्यू + RPC सब बंद)
     • सिर्फ़ बुलाए हुए Gmail ही member बन सकते हैं
     • सारा डेटा आपके ही Supabase project में
     • ऐप config.js में कुछ बदलने की ज़रूरत नहीं — ऐप खुद पूछ लेता है
   ============================================================= */

/* ── 0) घर की पंक्ति पक्की करो (idempotent) ────────────────────────────
   tw_home() जो ID लौटाता है, उसी ID वाली पंक्ति tw_households में होनी
   चाहिए — नहीं तो RLS का "id = tw_home()" कभी मेल नहीं खाता। */
do $tw$
begin
  insert into public.tw_households (id, name)
  values (public.tw_home(), 'TRACTOR WALA')
  on conflict (id) do nothing;
  raise notice 'OK: household %', public.tw_home();
end $tw$;

/* ── 1) सिर्फ़ परिवार का सदस्य = घर का हिसाब देख सकता है ───────────── */
create or replace function public.tw_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $tw$
  select exists (
    select 1 from public.tw_members m
    where m.user_id = auth.uid() and m.household_id = h
  );
$tw$;
revoke execute on function public.tw_member(uuid) from public;
grant execute on function public.tw_member(uuid) to anon, authenticated, service_role;

/* ── 2) ऐप खुद पूछे — site public है या private ───────────────────── */
create or replace function public.tw_site_mode() returns text
language sql stable security definer set search_path = public as $tw$
  select case
    when exists (
      select 1 from pg_policies p
      where p.schemaname = 'public' and p.tablename = 'tw_farmers'
        and 'anon' = any (p.roles)
    ) then 'public'
    else 'private'
  end;
$tw$;
revoke execute on function public.tw_site_mode() from public;
grant execute on function public.tw_site_mode() to anon, authenticated;

/* ── 3) RLS — हिसाब की हर टेबल: सिर्फ़ logged-in member ────────────── */
do $tw$
declare t text;
        pp record;
begin
  foreach t in array array[
    'tw_farmers','tw_seasons','tw_rates','tw_entries','tw_payments',
    'tw_openings','tw_expenses','tw_drivers','tw_attendance',
    'tw_salary_payments','tw_bookings','tw_settings','tw_rows',
    'tw_payment_allocations','tw_sync_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    /* SAARI purani policies hata do — kisi bhi naam se (schema.sql me
       kuch 'tw_alloc_*' naam rakhe the, wo bhi) */
    for pp in select policyname from pg_policies
             where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', pp.policyname, t);
    end loop;
    execute format(
      'create policy %I_read on public.%I for select to authenticated using (public.tw_member(household_id))',
      t, t);
    execute format(
      'create policy %I_write on public.%I for insert to authenticated with check (public.tw_member(household_id))',
      t, t);
    execute format(
      'create policy %I_update on public.%I for update to authenticated using (public.tw_member(household_id)) with check (public.tw_member(household_id))',
      t, t);
  end loop;
  raise notice 'OK: rls — 15 tables (sirf member)';
end $tw$;

/* ── 4) सदस्य टेबल — कोई खुद को member नहीं बना सकता ──────────────── */
do $tw$
declare pp record;
begin
  alter table public.tw_members enable row level security;
  for pp in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'tw_members' loop
    execute format('drop policy if exists %I on public.tw_members', pp.policyname);
  end loop;
  create policy tw_members_read on public.tw_members
    for select to authenticated using (public.tw_member(public.tw_home()));
  -- ❌ कोई insert/update policy नहीं — सिर्फ़ trigger (SECURITY DEFINER) जोड़ता है
  revoke insert, update, delete on public.tw_members from anon, authenticated;
  raise notice 'OK: tw_members — sirf trigger se join';
end $tw$;

/* ── 5) घर की टेबल — पढ़ना भी सिर्फ़ member को ─────────────────────── */
do $tw$
declare pp record;
begin
  alter table public.tw_households enable row level security;
  for pp in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'tw_households' loop
    execute format('drop policy if exists %I on public.tw_households', pp.policyname);
  end loop;
  create policy tw_households_read on public.tw_households
    for select to authenticated using (id = public.tw_home());
  revoke all on public.tw_households from anon;
  raise notice 'OK: tw_households';
end $tw$;

/* ── 6) व्यू — Postgres में view RLS bypass करती है, इसलिए इन्हें
      security_invoker बनाना ज़रूरी है, वरना anon किसान का नाम-मोबाइल
      और बकाया पढ़ लेता है ─────────────────────────────────────────── */
do $tw$
declare v text;
begin
  foreach v in array array['v_entry_fifo','v_farmer_balance','v_season_pnl','v_evening_tally'] loop
    if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relname = v and c.relkind = 'v') then
      execute format('alter view public.%I set (security_invoker = true)', v);
      execute format('revoke all on public.%I from anon', v);
      execute format('grant select on public.%I to authenticated', v);
    else
      raise notice 'skip: view % nahi mili', v;
    end if;
  end loop;
  raise notice 'OK: views — security_invoker + anon revoke';
end $tw$;

/* ── 7) SECURITY DEFINER function — anon को execute नहीं ─────────── */
do $tw$
begin
  if exists (select 1 from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
             where n.nspname = 'public' and pr.proname = 'tw_recompute_ledger') then
    execute 'revoke execute on function public.tw_recompute_ledger() from public, anon, authenticated';
    execute 'revoke execute on function public.tw_recompute_ledger() from authenticated';
  execute 'grant execute on function public.tw_recompute_ledger() to service_role';
  else
    raise notice 'skip: tw_recompute_ledger (schema-part2.sql nahi chala)';
  end if;
end $tw$;

/* सदस्य-सूची: अब सिर्फ़ member को ही दिखेगी */
create or replace function public.tw_members_list()
returns table(user_id uuid, email text, display_name text, role text, created_at timestamptz)
language sql security definer set search_path = public as $tw$
  select m.user_id, u.email, m.display_name, m.role, m.created_at
  from public.tw_members m
  left join auth.users u on u.id = m.user_id
  where public.tw_member(m.household_id)
  order by m.created_at;
$tw$;
revoke execute on function public.tw_members_list() from public;
grant execute on function public.tw_members_list() to authenticated;

/* बुलाने का काम: सिर्फ़ member */
create or replace function public.tw_invite_member(p_email text) returns void
language plpgsql security definer set search_path = public as $tw$
begin
  if not public.tw_member(public.tw_home()) then
    raise exception 'सिर्फ़ परिवार का सदस्य ही बुला सकता है';
  end if;
  if p_email is null or p_email not like '%@%' then
    raise exception 'सही Gmail डालें';
  end if;
  insert into public.tw_invites (email, invited_by)
  values (lower(p_email), auth.uid())
  on conflict (email) do nothing;
end $tw$;
revoke execute on function public.tw_invite_member(text) from public;
grant execute on function public.tw_invite_member(text) to authenticated;

/* ── 8) बुलावट की सूची ───────────────────────────────────────────── */
create table if not exists public.tw_invites (
  email      text primary key,
  invited_by uuid,
  created_at timestamptz not null default now()
);
do $tw$
declare pp record;
begin
  alter table public.tw_invites enable row level security;
  for pp in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'tw_invites' loop
    execute format('drop policy if exists %I on public.tw_invites', pp.policyname);
  end loop;
  create policy tw_invites_read on public.tw_invites for select to authenticated
    using (public.tw_member(public.tw_home()));
  create policy tw_invites_write on public.tw_invites for insert to authenticated
    with check (public.tw_member(public.tw_home()));
  revoke all on public.tw_invites from anon;
  raise notice 'OK: tw_invites';
end $tw$;

/* ── 9) पहली बार लॉगिन करते ही परिवार में जुड़ जाए ─────────────────── */
create or replace function public.tw_join_invited() returns trigger
language plpgsql security definer set search_path = public as $tw$
begin
  if new.email is null then return new; end if;
  if exists (select 1 from public.tw_invites i where lower(i.email) = lower(new.email)) then
    insert into public.tw_members (user_id, household_id, role, display_name)
    values (new.id, public.tw_home(), 'member',
            coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
    on conflict (user_id) do nothing;
  end if;
  return new;
end $tw$;
revoke execute on function public.tw_join_invited() from public;
drop trigger if exists tw_join_invited_trg on auth.users;
create trigger tw_join_invited_trg after insert on auth.users
  for each row execute function public.tw_join_invited();

/* ── 10) पहुँच कोड — सही कॉलम + सही conflict target ───────────────── */
do $tw$
begin
  if exists (select 1 from pg_constraint c join pg_class t on t.oid = c.conrelid
             where t.relname = 'tw_settings' and c.contype = 'u'
               and pg_get_constraintdef(c.oid) like '%household_id%key%') then
    execute $q$insert into public.tw_settings (id, household_id, key, value)
            values ('family_code', public.tw_home(), 'family_code', '{"code":""}'::jsonb)
            on conflict (household_id, key) do update set value = excluded.value$q$;
  else
    execute $q$insert into public.tw_settings (id, household_id, key, value)
            values ('family_code', public.tw_home(), 'family_code', '{"code":""}'::jsonb)
            on conflict (id) do update set value = excluded.value$q$;
  end if;
  raise notice 'OK: family_code setting';
end $tw$;

/* ── 12) GRANT की क़िला — RLS के ऊपर एक परत और ───────────────────────
   RLS अपने आप बहुत मज़बूत है, पर Postgres में अलग से "हक़" (GRANT) भी
   होता है। schema.sql ने public मोड के लिए anon को INSERT/UPDATE का
   हक़ दे दिया था। निजी मोड में वो हक़ हटा दो — ताकि कल कोई नई टेबल बन जाए
   या किसी एक टेबल पर RLS चालू न रहे, तब भी बाहर वाला कुछ लिख न सके। ─── */
do $tw$
declare t text; v text;
begin
  foreach t in array array[
    'tw_farmers','tw_seasons','tw_rates','tw_entries','tw_payments',
    'tw_openings','tw_expenses','tw_drivers','tw_attendance',
    'tw_salary_payments','tw_bookings','tw_settings','tw_rows',
    'tw_payment_allocations','tw_sync_log','tw_members',
    'tw_households','tw_invites'
  ] loop
    if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relname = t and c.relkind = 'r') then
      execute format('revoke insert, update, delete on public.%I from anon', t);
    end if;
  end loop;

  /* आगे जो भी नई टेबल बनेगी — उसमें भी anon को लिखने का हक़ नहीं */
  execute 'alter default privileges in schema public revoke insert, update, delete on tables from anon';

  /* व्यू: Postgres व्यू को टेबल जैसा इस्तेमाल करने देता है (INSERT INTO view) —
     इसलिए व्यू पर भी लिखने का हक़ हटा दो */
  foreach v in array array['v_entry_fifo','v_farmer_balance','v_season_pnl','v_evening_tally'] loop
    if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relname = v and c.relkind = 'v') then
      execute format('revoke insert, update, delete on public.%I from anon, authenticated', v);
    end if;
  end loop;
  raise notice 'OK: grants — anon ko sirf padhna';
end $tw$;

/* ── 13) फ़ंक्शन — anon को सिर्फ़ "साइट निजी है या नहीं" पूछने का हक़ ──
   बाकी सब फ़ंक्शन (हिसाब गिनना, सेहत की जाँच, हार्टबीट) anon के लिए बंद —
   वरना कोई भी बाहर वाला गिनती देख सकता था या log में लिख सकता था। ───── */
do $tw$
declare p record;
begin
  for p in select pr.proname, pg_get_function_identity_arguments(pr.oid) as args
           from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
           where n.nspname = 'public' and pr.proname like 'tw\_%' loop
    if p.proname <> 'tw_site_mode' then
      execute format('revoke execute on function public.%I(%s) from public, anon', p.proname, p.args);
    end if;
  end loop;

  /* जिनकी ज़रूरत है (पॉलिसी + ऐप) — उन्हें साफ़-साफ़ दो */
  execute 'grant execute on function public.tw_site_mode() to anon, authenticated';
  execute 'grant execute on function public.tw_member(uuid) to authenticated, service_role';
  execute 'grant execute on function public.tw_members_list() to authenticated';
  execute 'grant execute on function public.tw_invite_member(text) to authenticated';
  execute 'grant execute on function public.tw_home() to authenticated, service_role';
  execute 'grant execute on function public.tw_allowed(uuid) to authenticated, service_role';
  execute 'grant execute on function public.tw_allocate_payment(text, text, numeric) to authenticated, service_role';
  execute 'grant execute on function public.tw_recompute_ledger() to service_role';
  raise notice 'OK: functions — anon se execute chheen liya';
end $tw$;

/* ── 14) सेहत की जाँच — अब सिर्फ़ परिवार को गिनती दिखे ────────────────
   keepalive.sql ने tw_health() को SECURITY DEFINER बनाया था → anon भी
   "कितने किसान, कितनी एंट्री" गिन सकता था। अब non-member को सादा जवाब। */
do $tw$
begin
  if exists (select 1 from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
             where n.nspname = 'public' and pr.proname = 'tw_health') then
    execute $q$create or replace function public.tw_health() returns jsonb
      language sql stable security definer set search_path = public as $fn$
      select case when public.tw_member(public.tw_home()) then (
        select jsonb_build_object(
          'ok',             true,
          'last_activity',  (select max(created_at) from public.tw_sync_log),
          'idle_hours',     (select round(extract(epoch from (now() - max(created_at))) / 3600.0, 1) from public.tw_sync_log),
          'idle_days',      (select round(extract(epoch from (now() - max(created_at))) / 86400.0, 2) from public.tw_sync_log),
          'heartbeats_24h', (select count(*) from public.tw_sync_log where tbl = 'keepalive' and created_at > now() - interval '24 hours'),
          'nightly_ok',     (select count(*) > 0 from public.tw_sync_log where tbl = 'recompute' and created_at > now() - interval '48 hours'),
          'entries',        (select count(*) from public.tw_entries),
          'farmers',        (select count(*) from public.tw_farmers),
          'at',             now())
      ) else jsonb_build_object('ok', true, 'private', true, 'at', now())
      end
    $fn$;
    $q$;
    execute 'grant execute on function public.tw_health() to authenticated, service_role';
    raise notice 'OK: tw_health — sirf member ko ginti';
  else
    raise notice 'skip: tw_health (keepalive.sql nahi chala)';
  end if;
end $tw$;

/* ── 11) पहला सदस्य (मालिक) — अपना Gmail यहाँ डालें ───────────────── */
insert into public.tw_invites (email) values ('OWNER_EMAIL_YAHAN_DALEN')
on conflict (email) do nothing;

/* ── 15) आख़िरी जाँच — ये आँकड़े ठीक दिखने चाहिए ────────────────────
   anon_write = 0 (बाहर वाला कुछ लिख नहीं सकता)
   anon_rules = 0 (anon के लिए कोई RLS नियम नहीं)
   mode       = private
   ─────────────────────────────────────────────────────────────────── */
select
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'
      and privilege_type in ('INSERT','UPDATE','DELETE')) as anon_write,
  (select count(*) from pg_policies
    where schemaname = 'public' and 'anon' = any(roles))           as anon_rules,
  (select public.tw_site_mode())                                    as mode;

do $tw$ begin
  raise notice '✅ PRIVATE MODE ON — अब सिर्फ़ बुलाए हुए Gmail ही हिसाब देख सकते हैं।';
end $tw$;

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
