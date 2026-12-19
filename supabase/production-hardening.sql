/* =============================================================
   TRACTOR WALA — non-destructive production hardening
   -------------------------------------------------------------
   Run AFTER supabase/schema.sql and supabase/farmer-deletion-guard.sql.
   This file intentionally preserves the currently selected PUBLIC mode:
   normal anon/authenticated SELECT/INSERT/UPDATE access remains, but
   arbitrary-household inserts and dangerous table privileges are removed.
   It does not delete, reset, or rewrite any farmer/accounting row.
   ============================================================= */

/* Required schema checks: fail before changing anything on an incomplete
   installation instead of silently creating a partial security setup. */
do $check$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tw_rows'
      and column_name = 'household_id'
  ) then
    raise exception 'tw_rows.household_id missing — पहले supabase/schema.sql चलाएँ';
  end if;
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'tw_sync_log' and c.relkind = 'r'
  ) then
    raise exception 'tw_sync_log missing — पहले supabase/schema.sql चलाएँ';
  end if;
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'tw_allowed'
  ) then
    raise exception 'tw_allowed() missing — पहले supabase/schema.sql चलाएँ';
  end if;
end;
$check$;

/* Marker lookups and normal sync lookups stay indexed as data grows. */
create index if not exists tw_rows_household_tbl_id_idx
  on public.tw_rows (household_id, tbl, id);
create index if not exists tw_rows_deletions_household_idx
  on public.tw_rows (household_id) where tbl = 'deletions';
create index if not exists tw_farmers_household_name_idx
  on public.tw_farmers (household_id, lower(name));
create index if not exists tw_openings_farmer_idx
  on public.tw_openings (farmer_id, created_at);
create index if not exists tw_bookings_farmer_idx
  on public.tw_bookings (farmer_id, book_date);

/* Remove the legacy INSERT WITH CHECK (true) policy. In public mode retain
   one household-scoped insert policy; in private mode do not create an anon
   policy. Existing SELECT/UPDATE policies are left untouched. */
do $policy$
declare
  p record;
  public_mode boolean;
begin
  select exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tw_farmers'
      and 'anon' = any(roles)
  ) into public_mode;

  for p in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'tw_rows'
      and cmd = 'INSERT' and coalesce(with_check, '') = 'true'
  loop
    execute format('drop policy if exists %I on public.tw_rows', p.policyname);
  end loop;

  if public_mode then
    drop policy if exists tw_rows_insert on public.tw_rows;
    drop policy if exists tw_rows_write on public.tw_rows;
    create policy tw_rows_write on public.tw_rows
      for insert to anon, authenticated
      with check (public.tw_allowed(household_id));
  else
    drop policy if exists tw_rows_insert on public.tw_rows;
  end if;
end;
$policy$;

/* RLS does not protect TRUNCATE and several table-level privileges are not
   needed by PostgREST. Revoke only dangerous/excess privileges; the public
   mode's ordinary SELECT/INSERT/UPDATE grants deliberately remain. */
do $grants$
declare
  t text;
  r text;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename like 'tw\_%'
  loop
    foreach r in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = r) then
        execute format(
          'revoke delete, truncate, trigger, references on public.%I from %I', t, r
        );
      end if;
    end loop;
  end loop;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format(
        'alter default privileges in schema public revoke delete, truncate, trigger, references on tables from %I', r
      );
    end if;
  end loop;
end;
$grants$;

/* Views must not bypass the RLS of their underlying tables. This is also
   safe in public mode: the underlying public policies still apply. */
do $views$
declare
  v record;
  r text;
begin
  for v in
    select c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'v'
  loop
    execute format('alter view public.%I set (security_invoker = true)', v.relname);
    foreach r in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = r) then
        execute format(
          'revoke insert, update, delete, truncate, trigger, references on public.%I from %I',
          v.relname, r
        );
      end if;
    end loop;
  end loop;
end;
$views$;

/* The security-definer maintenance RPC is not a browser API. The existing
   nightly cron runs as postgres and continues to work. */
do $functions$
declare
  r text;
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'tw_recompute_ledger'
  ) then
    alter function public.tw_recompute_ledger() set search_path = public, pg_temp;
    execute 'revoke execute on function public.tw_recompute_ledger() from public';
    foreach r in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = r) then
        execute format('revoke execute on function public.tw_recompute_ledger() from %I', r);
      end if;
    end loop;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      grant execute on function public.tw_recompute_ledger() to service_role;
    end if;
  end if;

  /* tw_allocate_payment is SECURITY INVOKER (not a bypass), so its execute
     privilege is intentionally preserved for older compatible Edge clients.
     Postgres RLS still applies to every table it reads or writes. */
end;
$functions$;

/* Public, read-only health probe for GitHub Actions. It returns no farmer,
   accounting, member, or log data and works even if private mode is enabled
   later. */
create or replace function public.tw_keepalive_ping()
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $ping$
  select jsonb_build_object('ok', true, 'at', now())
$ping$;

/* Server-side heartbeat is executable only by the database owner/service
   role, never by browser roles. It appends one small log row and never
   deletes old data. */
create or replace function public.tw_keepalive_heartbeat()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $heartbeat$
declare
  v_at timestamptz := now();
begin
  insert into public.tw_sync_log (tbl, row_id, note)
  values ('keepalive', 'hb', format('heartbeat at %s', v_at));
  return jsonb_build_object('ok', true, 'at', v_at);
end;
$heartbeat$;

do $keepalive_privileges$
declare
  r text;
begin
  revoke execute on function public.tw_keepalive_ping() from public;
  revoke execute on function public.tw_keepalive_heartbeat() from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('grant execute on function public.tw_keepalive_ping() to %I', r);
      execute format('revoke execute on function public.tw_keepalive_heartbeat() from %I', r);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.tw_keepalive_ping() to service_role;
    grant execute on function public.tw_keepalive_heartbeat() to service_role;
  end if;
end;
$keepalive_privileges$;

/* Keep the already-working nightly ledger job. Add a separate six-hour
   heartbeat only when pg_cron is available; no extension or data reset is
   forced on installations that do not provide it. */
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('tw-keepalive');
    exception when others then
      null;
    end;
    perform cron.schedule(
      'tw-keepalive', '7 */6 * * *',
      $cmd$select public.tw_keepalive_heartbeat();$cmd$
    );
  end if;
end;
$cron$;

/* Verification query: no data rows are returned, only security metadata. */
select
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'tw_rows'
      and cmd = 'INSERT' and coalesce(with_check, '') = 'true') as open_insert_policies,
  (select count(*) from pg_trigger
    where tgname = 'tw_farmer_deletion_guard' and not tgisinternal) as deletion_guard_triggers,
  (select public.tw_keepalive_ping()) as keepalive;
