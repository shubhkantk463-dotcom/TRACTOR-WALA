# Supabase keep-alive — safe, read-only setup

## What is verified

- The connected project was `ACTIVE_HEALTHY` when checked on 2026-12-18.
- Its existing `tw-nightly-ledger` pg_cron job (job 6, `17 2 * * *`, user
  `postgres`) had completed successfully. The hardening migration preserves it.
- Supabase's [official project-pausing guide](https://supabase.com/docs/guides/platform/free-project-pausing)
  says Free Plan projects with low database activity over a 7-day period may be
  paused. It typically expects a few user requests per day. Paid projects are
  not automatically paused for inactivity; Pro is the guaranteed way to prevent
  this specific automatic pause.
- The management connector used for this repository does **not** expose the
  organization's plan. Therefore the plan and the cause of any previous
  disappearance must be checked in the Supabase dashboard; pausing is not
  assumed to be the proven cause.

A health check reduces inactivity risk; it is **not** a promise that Supabase
will never pause, and scheduled GitHub runs can be delayed.

## Two independent layers

1. **Database heartbeat** — `production-hardening.sql` (or `keepalive.sql`)
   creates `tw-keepalive` at `7 */6 * * *`. Its owner-only/security-definer
   function appends one small `tw_sync_log` row and never deletes old rows.
   Browser roles cannot execute the heartbeat function. This also keeps the
   app's existing health card informed.
2. **External user API health check** — `.github/workflows/keepalive.yml` runs
   at `37 */6 * * *` (four times/day) and on manual dispatch. It calls only
   `POST /rest/v1/rpc/tw_keepalive_ping` with the publishable/anon key. The RPC
   returns `{ ok, at }`; no farmer, accounting, PIN, member, or log row is read
   or written. A response is healthy only when HTTP succeeds and JSON contains
   `ok: true`.

The reference copy `supabase/keepalive-github-actions.yml` must remain identical
to the active workflow.

## One-time GitHub setup

1. Install the SQL health functions using the hardening runbook.
2. Open **GitHub repository → Settings → Secrets and variables → Actions**.
3. Add these repository secrets:
   - `SUPABASE_URL` = the project URL, for example `https://PROJECT_REF.supabase.co`
   - `SUPABASE_ANON_KEY` = the **publishable/anon** key
4. Never add or use `SUPABASE_SERVICE_ROLE_KEY`, a secret API key, database
   password, entry PIN, or delete PIN in this workflow.
5. Open **Actions → Supabase Keep-Alive → Run workflow** once. Subsequent runs
   are scheduled automatically. Keep `contents: read` as the only token permission.

For a local manual check, use environment variables rather than committing an
ignored `supabase/keepalive.env` file:

```bash
export SUPABASE_URL='https://PROJECT_REF.supabase.co'
export SUPABASE_ANON_KEY='PUBLISHABLE_OR_ANON_KEY'
python3 supabase/keepalive.py --json
# Equivalent: bash supabase/keepalive.sh --json
```

Expected result: `OK`, HTTP 200, and exit code 0. Other exit codes are:
1=paused/unavailable, 2=auth/configuration, 3=network/timeout, and 4=RPC/schema
or another error. Upstream response bodies are not printed because they can
contain internal details.

## Verify in Supabase

```sql
select public.tw_keepalive_ping();

select jobid, jobname, username, active, schedule
from cron.job
where jobname in ('tw-nightly-ledger', 'tw-keepalive')
order by jobid;

select
  has_function_privilege('anon', 'public.tw_keepalive_ping()', 'EXECUTE') as anon_can_ping,
  has_function_privilege('anon', 'public.tw_keepalive_heartbeat()', 'EXECUTE') as anon_can_heartbeat;
-- Expected: true, false
```

Do not run the old destructive/broad-grant heartbeat examples. The current
`keepalive.sql` is append-only and least-privilege. Do not run `private-mode.sql`
or `SETUP-ONE-PASTE.sql` as a keep-alive step.

## If a run fails or the project pauses

- Check the Actions log and Supabase project health/dashboard first.
- For 401/403, verify the publishable key and that `keepalive.sql` or
  `production-hardening.sql` installed the RPC grants.
- For a paused project, the owner can use **Resume project** in the dashboard.
  Supabase's official guide describes the restore window and warning emails.
- Monitor the owner warning email roughly one week before a possible Free-Plan
  pause. Visiting the dashboard or generating genuine application activity can
  help; do not replace real monitoring with an assumed cron guarantee.
- If the workload requires guaranteed availability, evaluate the appropriate
  paid plan and backups/PITR rather than adding more aggressive write pings.

## Backup scope

`backup-before-hardening.sql` creates a private, count-verified snapshot of the
current `public.tw_*` tables. It does not copy Auth identities or Storage
binaries. `restore-backup-20261218.sql` is disaster-recovery only: it refuses
nonempty targets and never overwrites existing rows. See
`HARDENING-RUNBOOK.md` before running any backup or restore file.
