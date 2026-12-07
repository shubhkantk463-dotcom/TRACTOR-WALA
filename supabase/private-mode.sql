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
    execute format('alter view public.%I set (security_invoker = true)', v);
    execute format('revoke all on public.%I from anon', v);
    execute format('grant select on public.%I to authenticated', v);
  end loop;
  raise notice 'OK: views — security_invoker + anon revoke';
end $tw$;

/* ── 7) SECURITY DEFINER function — anon को execute नहीं ─────────── */
revoke execute on function public.tw_recompute_ledger() from public;
grant execute on function public.tw_recompute_ledger() to authenticated, service_role;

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
insert into public.tw_settings (id, household_id, key, value)
values ('family_code', public.tw_home(), 'family_code', '{"code":""}'::jsonb)
on conflict (household_id, key) do update set value = excluded.value;

/* ── 11) पहला सदस्य (मालिक) — अपना Gmail यहाँ डालें ───────────────── */
insert into public.tw_invites (email) values ('OWNER_EMAIL_YAHAN_DALEN')
on conflict (email) do nothing;

raise notice '✅ PRIVATE MODE ON — अब सिर्फ़ बुलाए हुए Gmail ही हिसाब देख सकते हैं।';
