/* =============================================================
   TRACTOR WALA — permanent farmer deletion write guard
   -------------------------------------------------------------
   Existing installation: Supabase → SQL Editor → paste this whole
   file → Run. It is idempotent and does not delete any existing row.

   Updated clients hide rows matched by `deletions` tombstones. This
   guard also rejects a late INSERT/UPDATE from an old entry page,
   old app, or Edge Function after its cached farmer list became stale.
   Fresh farmer IDs and `deletions` marker writes remain allowed.
   ============================================================= */

create or replace function public.tw_farmer_deletion_guard() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $guard$
declare
  v_table text;
  v_row_id text;
  v_farmer_id text;
begin
  if TG_TABLE_NAME = 'tw_rows' then
    v_table := NEW.tbl;
    v_row_id := coalesce(NEW.data->>'id', '');
    if NEW.tbl = 'farmers' then
      v_farmer_id := v_row_id;
    else
      v_farmer_id := coalesce(NEW.data->>'farmerId', NEW.data->>'farmer_id', '');
    end if;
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
    else
      v_farmer_id := NEW.farmer_id::text;
    end if;
  end if;

  /* Tombstones must always propagate; unrelated tables keep old behavior. */
  if v_table = 'deletions' then return NEW; end if;
  if v_table not in ('farmers', 'diary', 'payments', 'opening', 'bookings') then
    return NEW;
  end if;

  /* SECURITY DEFINER reads markers across RLS, so household scope is
     mandatory. Never match by name: a fresh same-name farmer is allowed. */
  if exists (
    select 1
    from public.tw_rows r
    where r.household_id = NEW.household_id
      and r.tbl = 'deletions'
      and (
        (
          v_farmer_id <> ''
          and (
            r.data->>'farmerId' = v_farmer_id
            or r.data->'farmerIds' ? v_farmer_id
          )
        )
        or (
          v_row_id <> ''
          and r.data->'rows'->v_table ? v_row_id
        )
      )
  ) then
    raise exception 'TRACTOR_WALA_DELETED_FARMER: किसान या पंक्ति मिटाई जा चुकी है'
      using errcode = 'P0001';
  end if;

  return NEW;
end;
$guard$;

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
    'tw_payments', 'tw_openings', 'tw_bookings'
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
