# Tractor Wala — production hardening runbook

## Scope and access decision

This runbook preserves the selected **public mode**. It does not enable
member-only RLS, change `requireLogin`, rotate/reset a PIN, or require a
service-role key in a browser/GitHub workflow. Normal public SELECT/INSERT/UPDATE
access remains subject to `tw_allowed(household_id)` and the deletion guard.

The migration does not delete, truncate, reset, or rewrite existing business
rows. Supabase tombstones logically hide deleted data from updated clients and
block stale writes; they are not a guarantee of physical row removal.

## Safety rules

- Do not run `private-mode.sql` or `SETUP-ONE-PASTE.sql` for this public-mode
  deployment. They contain a different access model.
- Do not run the entire drifted `schema.sql` over an existing production
  project. It is for a compatible/new installation; use the standalone
  migrations below on the current project.
- Do not run `restore-backup-20261218.sql` during deployment. Restore is only
  for an empty-target disaster recovery and refuses every nonempty target.
- Do not put service-role/secret keys, real PINs, production data, or backup
  contents in GitHub, browser code, logs, chat, or test fixtures.
- Test with `tools/test/run_hardening_tests.sh`; it uses only local mocks and
  disposable PGlite databases.

## Order of operations

1. **Check project health and current definitions.** Confirm the project ref,
   region, plan in the dashboard, current cron jobs, table columns, policies,
   and Edge function names. Do not assume the local schema matches production.
2. **Take a restorable snapshot.** Run `backup-before-hardening.sql` as one
   `REPEATABLE READ` transaction. The migration-runner form starts with:

   ```sql
   set transaction isolation level repeatable read;
   ```

   followed by the file contents. The fixed schema name refuses overwrite.
   Verify the manifest count and that `anon` has no schema/table access.
   Snapshot scope is current `public.tw_*` tables only; Auth identities and
   Storage binaries are excluded and are not changed by this hardening.
3. **Install the deletion guard.** Run `farmer-deletion-guard.sql`. It creates
   helper/trigger functions and installs seven guards where the tables exist:
   generic sync, farmers, entries, payments, openings, bookings, and payment
   allocations. Existing rows are not physically deleted.
4. **Install public-mode hardening and keep-alive.** Run
   `production-hardening.sql`. It adds indexes, removes the unscoped `tw_rows`
   insert policy while retaining a household-scoped one, revokes dangerous
   table/view privileges, sets views to `security_invoker`, restricts the
   security-definer nightly maintenance RPC, and installs least-privilege
   health functions/cron. The security-invoker `tw_allocate_payment` execute
   privilege is intentionally preserved for older Edge compatibility; RLS
   still applies.
5. **Deploy the shared Edge source to all entry fallbacks.** The entry order is
   `smooth-responder` → `smooth-function` → `tw-api`; updating only the last
   function does not secure the responding path. Keep JWT verification ON.
   The source uses the caller JWT/public key, never substitutes a service-role
   key, fails closed on PIN settings errors, and reports mirror failures.
6. **Configure Actions.** Follow `KEEPALIVE-SETUP.md`. Use only `SUPABASE_URL`
   and the publishable/anon `SUPABASE_ANON_KEY` secret.
7. **Run the manual deployed Edge smoke.** Dispatch **Supabase Edge Smoke** with
   `tw-api` first, then all three slugs. It checks only `ping` and no-PIN
   rejection; it uses no valid PIN and performs no writes. The scheduled
   keep-alive workflow runs on the default branch after the change is merged.
8. **Build, push, and verify served content.** Run the complete local suite and
   build, push only the current Arena branch, then verify each actual publish
   target. A local build, dry run, or preview alone is not deployment evidence.

## Post-migration verification

Metadata/counts only; do not select farmer or PIN contents for a report:

```sql
-- Expected: zero unscoped insert policies and seven enabled guard triggers.
select count(*) as open_insert_policies
from pg_policies
where schemaname='public' and tablename='tw_rows'
  and cmd='INSERT' and coalesce(with_check,'')='true';

select tgrelid::regclass::text as table_name, tgenabled
from pg_trigger
where tgname='tw_farmer_deletion_guard' and not tgisinternal
order by 1;

-- Expected: public CRUD remains, dangerous DELETE/TRUNCATE is absent.
select
  has_table_privilege('anon','public.tw_rows','SELECT') as can_select,
  has_table_privilege('anon','public.tw_rows','INSERT') as can_insert,
  has_table_privilege('anon','public.tw_rows','UPDATE') as can_update,
  has_table_privilege('anon','public.tw_rows','DELETE') as can_delete,
  has_table_privilege('anon','public.tw_rows','TRUNCATE') as can_truncate;

select jobid, jobname, username, active, schedule
from cron.job order by jobid;

select public.tw_keepalive_ping();
```

Also compare business-row counts with the pre-migration counts, check both
nightly and keep-alive cron runs after their next scheduled windows, exercise
an isolated test project for real writes, and monitor Edge/Postgres logs. Do
not claim live delete/sync, old-client compatibility, or pause prevention from
local tests alone.

## Disaster restore

`restore-backup-20261218.sql` is deliberately restrictive:

- private backup schema and manifest must exist;
- every target table must be empty before any trigger is disabled;
- captured column lists and dependency order are used;
- user triggers are re-enabled after each table and on errors;
- exact per-table counts and sequences are verified;
- no existing row is deleted or overwritten.

Auth users must already exist if restoring `tw_members`; Storage binaries must
be recovered separately. Run only as the database owner in a transaction after
following Supabase's official restore guidance. A backup stored in the same
project is not a substitute for off-site backups or PITR.

## Local verification

```bash
npm ci --prefix tools/test
tools/test/run_hardening_tests.sh
```

The suite covers 34 SQL guard behaviors, full-schema/idempotent migration,
backup/restore safety, public-mode/RLS compatibility, 19 executed Edge behavior
checks, 28 payload-shape checks, 15 hardening-shape checks, four offline tests
of the manual live-smoke client, and source/built farmer-delete regressions.
The deployed smoke itself is manual and read-only; it is not run against
production by the local suite.
