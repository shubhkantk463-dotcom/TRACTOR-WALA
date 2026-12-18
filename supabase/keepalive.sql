/* =============================================================
   TRACTOR WALA — safe Supabase keep-alive (append-only)
   -------------------------------------------------------------
   Run after supabase/schema.sql. This version intentionally does NOT
   expose a browser-writable heartbeat or delete old log rows.

   - tw_keepalive_ping(): read-only public health probe for GitHub Actions;
     returns only { ok, at }, never farmer/accounting data.
   - tw_keepalive_heartbeat(): owner/service-role only; appends one small
     tw_sync_log row every six hours through pg_cron.
   - Existing tw-nightly-ledger job is left untouched.
   ============================================================= */

do $check$
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'tw_sync_log' and c.relkind = 'r'
  ) then
    raise exception 'tw_sync_log missing — पहले supabase/schema.sql चलाएँ';
  end if;
end;
$check$;

create or replace function public.tw_keepalive_ping()
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $ping$
  select jsonb_build_object('ok', true, 'at', now())
$ping$;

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

do $privileges$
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
$privileges$;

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

select public.tw_keepalive_ping() as keepalive;
