/* =============================================================
   DISASTER RECOVERY ONLY — restore tw_backup_20261218_pre_hardening
   -------------------------------------------------------------
   Never run this as a deployment, sync, cleanup, or routine test step.

   Safety properties:
   - Refuses if ANY target public.tw_* table contains even one row.
   - Refuses if the private backup schema/manifest is missing.
   - Uses the column list captured at backup time; schema drift fails safely.
   - Restores in foreign-key dependency order.
   - Temporarily disables USER triggers only while inserting into empty target
     tables, so old rows + their tombstones can be restored exactly. Triggers
     are re-enabled after every table and again on any error.
   - Does not delete or overwrite existing rows.
   - Resets sequences after restoring explicit IDs.

   Auth identities and Storage binaries are outside this snapshot. matching
   Auth users must already exist if tw_members contains rows. The current
   pre-hardening project had zero Auth users/members. Run as the database
   owner in one transaction; repeatable read is recommended.
   ============================================================= */

do $restore$
declare
  m record;
  s record;
  v_count bigint;
  v_disabled text[] := '{}';
  t text;
begin
  if not exists (select 1 from information_schema.schemata
                 where schema_name = 'tw_backup_20261218_pre_hardening') then
    raise exception 'Backup schema tw_backup_20261218_pre_hardening is missing';
  end if;
  if not exists (select 1 from information_schema.tables
                 where table_schema = 'tw_backup_20261218_pre_hardening'
                   and table_name = 'manifest') then
    raise exception 'Backup manifest is missing';
  end if;

  /* Preflight every target before disabling any trigger or inserting anything. */
  for m in
    select table_name, column_list
      from tw_backup_20261218_pre_hardening.manifest
     order by restore_order, table_name
  loop
    if not exists (select 1 from information_schema.tables
                   where table_schema = 'public' and table_name = m.table_name
                     and table_type = 'BASE TABLE') then
      raise exception 'Restore refused: public.% is missing', m.table_name;
    end if;
    execute format('select count(*) from public.%I', m.table_name) into v_count;
    if v_count <> 0 then
      raise exception 'Restore refused: public.% contains % row(s); empty-target restore only',
        m.table_name, v_count;
    end if;
  end loop;

  begin
    for m in
      select table_name, column_list
        from tw_backup_20261218_pre_hardening.manifest
       order by restore_order, table_name
    loop
      execute format('alter table public.%I disable trigger user', m.table_name);
      v_disabled := array_append(v_disabled, m.table_name);
      execute format(
        'insert into public.%I (%s) select %s from tw_backup_20261218_pre_hardening.%I',
        m.table_name, m.column_list, m.column_list, m.table_name
      );
      execute format('alter table public.%I enable trigger user', m.table_name);
      v_disabled := array_remove(v_disabled, m.table_name);
    end loop;

    /* Verify every restored row count before allowing the transaction to commit. */
    for m in
      select table_name, row_count
        from tw_backup_20261218_pre_hardening.manifest
    loop
      execute format('select count(*) from public.%I', m.table_name) into v_count;
      if v_count <> m.row_count then
        raise exception 'Restore count mismatch for %: expected %, actual %',
          m.table_name, m.row_count, v_count;
      end if;
    end loop;

    /* Restore serial/bigserial sequence positions without changing IDs. */
    for s in
      select table_name, column_name
        from information_schema.columns
       where table_schema = 'public'
         and column_default like 'nextval(%'
         and table_name in (
           select table_name from tw_backup_20261218_pre_hardening.manifest
         )
    loop
      execute format(
        'select setval(pg_get_serial_sequence(%L, %L)::regclass, '
        || 'coalesce(max(%I), 1), count(*) > 0) from public.%I',
        'public.' || s.table_name, s.column_name,
        s.column_name, s.table_name
      );
    end loop;
  exception when others then
    /* Best-effort trigger recovery, then preserve the original failure. */
    foreach t in array v_disabled loop
      begin
        execute format('alter table public.%I enable trigger user', t);
      exception when others then
        raise warning 'Could not re-enable triggers on public.%: %', t, sqlerrm;
      end;
    end loop;
    raise;
  end;
end;
$restore$;

/* Metadata-only result; per-table actual counts were verified inside the DO
   block above. No farmer, PIN, accounting, or Auth row is returned. */
select count(*) as restored_tables, coalesce(sum(row_count), 0) as restored_rows
from tw_backup_20261218_pre_hardening.manifest;
