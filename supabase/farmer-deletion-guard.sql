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
