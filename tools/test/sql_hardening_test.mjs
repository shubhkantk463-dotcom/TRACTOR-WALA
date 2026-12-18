import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
const db=new PGlite();await db.waitReady
await db.exec(`
 create role anon nologin; create role authenticated nologin; create role service_role nologin;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
 create schema storage; create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint);
`)
const root=fileURLToPath(new URL('../../supabase/', import.meta.url))
try {
  await db.exec(fs.readFileSync(root+'schema.sql','utf8'))
  console.log('schema.sql executed')
  await db.exec(fs.readFileSync(root+'production-hardening.sql','utf8'))
  console.log('production-hardening.sql executed')
  // Re-running the standalone migrations must not duplicate policies/triggers/jobs.
  await db.exec(fs.readFileSync(root+'farmer-deletion-guard.sql','utf8'))
  await db.exec(fs.readFileSync(root+'production-hardening.sql','utf8'))
  console.log('standalone migrations are idempotent')
  const result=await db.query(`select
    (select count(*)::int from pg_policies where schemaname='public') policies,
    (select count(*)::int from pg_trigger where tgname='tw_farmer_deletion_guard' and not tgisinternal) guards,
    (select count(*)::int from pg_policies where schemaname='public' and tablename='tw_rows' and cmd='INSERT' and coalesce(with_check,'')='true') open_insert,
    (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v' and c.reloptions @> array['security_invoker=true']) invoker_views,
    (select public.tw_keepalive_ping()->>'ok') ping`)
  console.log(result.rows[0])
  const r=result.rows[0]
  if(r.policies<30||r.guards!==7||r.open_insert!==0||r.invoker_views<4||r.ping!=='true')throw new Error('full schema verification failed')
  console.log('PASS full schema + guard + hardening rehearsal')

  // Disposable fixture data only. Never run this script against production.
  await db.query("insert into public.tw_farmers(id,name,created_at) values('F1','Backup Test',now()-interval '1 day')")
  await db.query("insert into public.tw_entries(id,farmer_id,entry_date,amount) values('E1','F1',current_date,100)")
  await db.query("insert into public.tw_payments(id,farmer_id,pay_date,amount) values('P1','F1',current_date,25)")
  await db.query("insert into public.tw_payment_allocations(payment_id,entry_id,amount) values('P1','E1',25)")
  await db.query("insert into public.tw_rows(id,tbl,data) values('farmers_OLD','farmers','{\"id\":\"OLD\",\"name\":\"Deleted Backup\",\"createdAt\":1000}')")
  await db.query("insert into public.tw_rows(id,tbl,data) values('deletions_backup','deletions','{\"id\":\"deletions_backup\",\"farmerId\":\"OLD\",\"name\":\"Deleted Backup\",\"deletedAt\":2000,\"rows\":{\"farmers\":[\"OLD\"]}}')")
  await db.query("insert into public.tw_sync_log(tbl,row_id,note) values('fixture','1','disposable')")
  await db.exec('begin isolation level repeatable read;\n'+fs.readFileSync(root+'backup-before-hardening.sql','utf8')+'\ncommit;')
  console.log('private backup executed')
  const counts=await db.query("select (select count(*)::int from public.tw_rows) public_rows,(select count(*)::int from tw_backup_20261218_pre_hardening.tw_rows) backup_rows,(select count(*)::int from tw_backup_20261218_pre_hardening.manifest) tables")
  if(counts.rows[0].public_rows!==counts.rows[0].backup_rows||counts.rows[0].tables!==17)throw new Error('backup counts wrong '+JSON.stringify(counts.rows[0]))
  let anonDenied=false
  try { await db.exec('set role anon; select count(*) from tw_backup_20261218_pre_hardening.tw_rows; reset role;') } catch(e) { anonDenied=true; await db.exec('reset role;') }
  if(!anonDenied)throw new Error('anon could read private backup')
  console.log('PASS backup counts and anon denial')

  let refused=false
  try { await db.exec(fs.readFileSync(root+'restore-backup-20261218.sql','utf8')) } catch(e) { refused=String(e.message).includes('Restore refused') }
  if(!refused)throw new Error('nonempty restore was not refused')
  console.log('PASS nonempty restore refusal')

  await db.exec(`truncate table public.tw_attendance,public.tw_bookings,public.tw_drivers,public.tw_entries,public.tw_expenses,public.tw_farmers,public.tw_households,public.tw_members,public.tw_openings,public.tw_payment_allocations,public.tw_payments,public.tw_rates,public.tw_rows,public.tw_salary_payments,public.tw_seasons,public.tw_settings,public.tw_sync_log restart identity cascade`)
  await db.exec('begin isolation level repeatable read;\n'+fs.readFileSync(root+'restore-backup-20261218.sql','utf8')+'\ncommit;')
  const restored=await db.query(`select
    (select count(*)::int from public.tw_rows) rows,
    (select count(*)::int from public.tw_farmers) farmers,
    (select count(*)::int from public.tw_entries) entries,
    (select count(*)::int from public.tw_payment_allocations) allocations,
    (select count(*)::int from pg_trigger where tgname='tw_farmer_deletion_guard' and tgenabled<>'D') enabled_guards`)
  console.log(restored.rows[0])
  const v=restored.rows[0]
  if(v.rows!==2||v.farmers!==1||v.entries!==1||v.allocations!==1||v.enabled_guards!==7)throw new Error('restore verification failed')
  const seq=await db.query("insert into public.tw_sync_log(tbl,row_id) values('post_restore','2') returning id")
  if(Number(seq.rows[0].id)<2)throw new Error('sequence not restored')
  console.log('PASS empty-target restore, exact rows, triggers, and sequence')

  // Public-mode compatibility and RLS boundary after all migrations.
  await db.exec('set role anon')
  let deletedBlocked=false
  try {
    await db.query("insert into public.tw_rows(id,tbl,data) values('farmers_OLD_REVIVE','farmers','{\"id\":\"OLD\",\"name\":\"Deleted Backup\",\"createdAt\":3000}')")
  } catch(e) { deletedBlocked=String(e.message).includes('TRACTOR_WALA_DELETED_FARMER') }
  if(!deletedBlocked)throw new Error('anon revived a captured deleted ID')
  await db.query("insert into public.tw_rows(id,tbl,data) values('farmers_FRESH','farmers','{\"id\":\"FRESH\",\"name\":\"Deleted Backup\",\"createdAt\":2000}')")
  let crossHouseholdBlocked=false
  try {
    await db.query("insert into public.tw_rows(id,tbl,data,household_id) values('expenses_cross','expenses','{}','22222222-2222-2222-2222-222222222222')")
  } catch(e) { crossHouseholdBlocked=true }
  if(!crossHouseholdBlocked)throw new Error('anon inserted into an unrelated household')
  await db.exec('reset role')
  const privileges=await db.query(`select
    has_table_privilege('anon','public.tw_rows','SELECT') as can_select,
    has_table_privilege('anon','public.tw_rows','INSERT') as can_insert,
    has_table_privilege('anon','public.tw_rows','UPDATE') as can_update,
    has_table_privilege('anon','public.tw_rows','DELETE') as can_delete,
    has_function_privilege('anon','public.tw_keepalive_ping()','EXECUTE') as can_ping,
    has_function_privilege('anon','public.tw_keepalive_heartbeat()','EXECUTE') as can_heartbeat`)
  const p=privileges.rows[0]
  if(!p.can_select||!p.can_insert||!p.can_update||p.can_delete||!p.can_ping||p.can_heartbeat)throw new Error('public-mode privileges wrong '+JSON.stringify(p))
  console.log('PASS anon fresh sync, deleted/cross-household blocks, and least-privilege health')
} finally { await db.close() }
