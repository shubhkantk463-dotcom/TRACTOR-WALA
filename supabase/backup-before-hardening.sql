/* =============================================================
   TRACTOR WALA — private pre-hardening database snapshot
   -------------------------------------------------------------
   Scope: all rows in the 17 current public.tw_* tables. This does not
   include Supabase Auth identities or Storage binaries; those services are
   not changed by the hardening migration. The current project was verified
   to have zero Auth users/members before this snapshot.

   Run as ONE REPEATABLE READ transaction so every table has the same
   database snapshot. For the Supabase migration runner, prepend:
       set transaction isolation level repeatable read;
   For psql, use BEGIN ISOLATION LEVEL REPEATABLE READ before this file and
   COMMIT after it. Do not run this file concurrently with another backup.

   The fixed schema name prevents accidental overwrite. To take a later
   backup, deliberately choose a new schema name in this file and the matching
   restore file. No public table is altered or deleted by this script.
   ============================================================= */

do $backup$
declare
  t text;
  r text;
  v_columns text;
  v_order integer;
  v_count bigint;
  m record;
begin
  if exists (select 1 from information_schema.schemata
             where schema_name = 'tw_backup_20261218_pre_hardening') then
    raise exception 'Backup schema already exists; refusing to overwrite it';
  end if;

  create schema tw_backup_20261218_pre_hardening;
  revoke all on schema tw_backup_20261218_pre_hardening from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema tw_backup_20261218_pre_hardening from %I', r);
    end if;
  end loop;

  create table tw_backup_20261218_pre_hardening.manifest (
    table_name text primary key,
    column_list text not null,
    row_count bigint not null,
    restore_order integer not null,
    copied_at timestamptz not null default now()
  );
  create table tw_backup_20261218_pre_hardening.meta (
    key text primary key,
    value jsonb not null
  );
  insert into tw_backup_20261218_pre_hardening.meta(key, value) values
    ('created_at', to_jsonb(now())),
    ('scope', '"public.tw_* tables only; Auth identities and Storage binaries excluded"'::jsonb),
    ('source', '"supabase/backup-before-hardening.sql"'::jsonb);

  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename like 'tw\_%'
    order by tablename
  loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
      into v_columns
      from information_schema.columns
     where table_schema = 'public' and table_name = t;
    if v_columns is null then
      raise exception 'No columns found for public.%', t;
    end if;

    v_order := case t
      when 'tw_households' then 10
      when 'tw_members' then 20       -- requires matching Auth users to exist
      when 'tw_farmers' then 30
      when 'tw_seasons' then 40
      when 'tw_drivers' then 50
      when 'tw_rates' then 60
      when 'tw_entries' then 70
      when 'tw_payments' then 80
      when 'tw_openings' then 90
      when 'tw_bookings' then 100
      when 'tw_expenses' then 110
      when 'tw_attendance' then 120
      when 'tw_salary_payments' then 130
      when 'tw_payment_allocations' then 140
      else 200
    end;

    execute format(
      'create table tw_backup_20261218_pre_hardening.%I as select * from public.%I', t, t
    );
    execute format(
      'insert into tw_backup_20261218_pre_hardening.manifest '
      || '(table_name, column_list, row_count, restore_order) '
      || 'select %L, %L, count(*), %s from tw_backup_20261218_pre_hardening.%I',
      t, v_columns, v_order, t
    );
    execute format('alter table tw_backup_20261218_pre_hardening.%I enable row level security', t);
    execute format('revoke all on table tw_backup_20261218_pre_hardening.%I from public', t);
    foreach r in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = r) then
        execute format('revoke all on table tw_backup_20261218_pre_hardening.%I from %I', t, r);
      end if;
    end loop;
  end loop;

  alter table tw_backup_20261218_pre_hardening.manifest enable row level security;
  alter table tw_backup_20261218_pre_hardening.meta enable row level security;
  revoke all on table tw_backup_20261218_pre_hardening.manifest from public;
  revoke all on table tw_backup_20261218_pre_hardening.meta from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on table tw_backup_20261218_pre_hardening.manifest from %I', r);
      execute format('revoke all on table tw_backup_20261218_pre_hardening.meta from %I', r);
    end if;
  end loop;

  if exists (select 1 from information_schema.tables
             where table_schema = 'auth' and table_name = 'users') then
    execute 'insert into tw_backup_20261218_pre_hardening.meta(key,value) '
         || 'select ''auth_user_count'', to_jsonb(count(*)) from auth.users';
  end if;

  /* Verify every copied row count before allowing the migration to commit. */
  for m in select table_name, row_count
             from tw_backup_20261218_pre_hardening.manifest
  loop
    execute format('select count(*) from public.%I', m.table_name) into v_count;
    if v_count <> m.row_count then
      raise exception 'Backup count mismatch for %: public=%, backup=%',
        m.table_name, v_count, m.row_count;
    end if;
  end loop;
end;
$backup$;

/* Metadata only: no farmer, PIN, accounting, or Auth row is returned. */
select count(*) as backed_up_tables,
       coalesce(sum(row_count), 0) as backed_up_rows
from tw_backup_20261218_pre_hardening.manifest;
