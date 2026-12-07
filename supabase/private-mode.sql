/* =============================================================
   TRACTOR WALA — निजी परिवार मोड (private mode)
   ------------------------------------------------------------
   कब चलाना है: Supabase → SQL Editor → New query → यह पूरी फ़ाइल
   पेस्ट → Run (एक बार)।

   ⚠️ Run करने से पहले नीचे 'OWNER_EMAIL_YAHAN_DALEN' की जगह अपना
   Gmail डाल दें (वही पहला सदस्य/मालिक बनेगा)।

   इसके बाद:
     • बिना लॉगिन कोई डेटा नहीं देख सकता (RLS सख़्त)
     • सिर्फ़ Gmail से लॉगिन करने वाले और जिन्हें बुलाया गया है
     • सारा डेटा आपके ही Supabase project में
     • ऐप में config.js → requireLogin: true कर दें
   ============================================================= */

/* 1) सिर्फ़ परिवार का सदस्य = घर का हिसाब देख सकता है */
create or replace function public.tw_member(h uuid) returns boolean
language sql stable as $tw$
  select exists (
    select 1 from public.tw_members m
    where m.user_id = auth.uid() and m.household_id = h
  );
$tw$;

/* 2) RLS — anon हटाओ; सिर्फ़ logged-in सदस्य */
do $tw$
declare t text;
begin
  foreach t in array array[
    'tw_farmers','tw_seasons','tw_rates','tw_entries','tw_payments',
    'tw_openings','tw_expenses','tw_drivers','tw_attendance',
    'tw_salary_payments','tw_bookings','tw_settings','tw_rows',
    'tw_payment_allocations'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('drop policy if exists %I_update on public.%I', t, t);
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
  raise notice 'OK: rls (private mode)';
exception when others then
  raise notice 'FAIL rls: %', sqrrm;
end $tw$;

/* 3) बुलावट की सूची (किस Gmail को बुलाया गया) */
create table if not exists public.tw_invites (
  email      text primary key,
  invited_by uuid,
  created_at timestamptz not null default now()
);
alter table public.tw_invites enable row level security;
drop policy if exists tw_invites_read on public.tw_invites;
drop policy if exists tw_invites_write on public.tw_invites;
create policy tw_invites_read on public.tw_invites for select to authenticated
  using (public.tw_member(public.tw_home()));
create policy tw_invites_write on public.tw_invites for insert to authenticated
  with check (public.tw_member(public.tw_home()));

/* 4) पहली बार लॉगिन करते ही परिवार में जुड़ जाए */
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

drop trigger if exists tw_join_invited_trg on auth.users;
create trigger tw_join_invited_trg after insert on auth.users
  for each row execute function public.tw_join_invited();

/* 5) सदस्य को बुलाने का तरीका (ऐप में "बुलाएँ" बटन इसी को बोलता है) */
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

/* 6) कौन-कौन जुड़ा है (सदस्यों की सूची) */
create or replace function public.tw_members_list()
returns table(user_id uuid, email text, display_name text, role text, created_at timestamptz)
language sql security definer set search_path = public as $tw$
  select m.user_id, u.email, m.display_name, m.role, m.created_at
  from public.tw_members m
  left join auth.users u on u.id = m.user_id
  order by m.created_at;
$tw$;

grant execute on function public.tw_invite_member(text) to authenticated;
grant execute on function public.tw_members_list() to authenticated;

/* 6b) ऐप खुद पूछे — साइट public है या private?
       private-mode.sql चलते ही ऐप अपने आप लॉगिन-गेट दिखा देगा,
       config.js में requireLogin लिखने की भी ज़रूरत नहीं। */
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

grant execute on function public.tw_site_mode() to anon, authenticated;

/* 7) पहला सदस्य (मालिक) — अपना Gmail यहाँ डालें */
insert into public.tw_invites (email) values ('OWNER_EMAIL_YAHAN_DALEN')
on conflict (email) do nothing;

/* 8) पहुँच कोड (ऐप का लॉगिन स्क्रीन) — खाली छोड़ें तो कोई कोड नहीं माँगा जाएगा
      इसे बाद में बदल भी सकते हैं:
        update public.tw_settings set value = '{"code":"1234"}'::jsonb where key='family_code'; */
insert into public.tw_settings (key, value) values ('family_code', '{"code":""}'::jsonb)
on conflict (key) do nothing;
