#!/usr/bin/env python3
"""Static security/deployment contracts; no network or production access."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
passed = 0


def check(name, condition):
    global passed
    if not condition:
        raise AssertionError(name)
    passed += 1
    print("✅", name)


def read(relative):
    return (ROOT / relative).read_text(encoding="utf-8")


active = read(".github/workflows/keepalive.yml")
reference = read("supabase/keepalive-github-actions.yml")
check("keep-alive workflow aur reference copy identical hain", active == reference)
check("keep-alive din mein chaar read-only checks schedule karta hai", "- cron: '37 */6 * * *'" in active)
check("workflow sirf publishable key secret use karta hai",
      "secrets.SUPABASE_ANON_KEY" in active
      and "secrets.SUPABASE_SERVICE_ROLE_KEY" not in active
      and "secrets.SUPABASE_SECRET_KEYS" not in active
      and "permissions:\n  contents: read" in active)

edge_smoke = read(".github/workflows/edge-smoke.yml")
check("deployed Edge smoke manual-only hai aur service secret use nahi karta",
      "workflow_dispatch:" in edge_smoke
      and "schedule:" not in edge_smoke
      and "secrets.SUPABASE_SERVICE_ROLE_KEY" not in edge_smoke
      and "tools/test/edge_live_smoke.py" in edge_smoke)

script = read("supabase/keepalive.py")
check("keep-alive farmer table nahi, dedicated health RPC use karta hai",
      "/rest/v1/rpc/tw_keepalive_ping" in script
      and "result.get(\"ok\") is not True" in script
      and "tw_farmers" not in script
      and "SERVICE_ROLE" not in script)

shell = read("supabase/keepalive.sh")
check("shell keep-alive hardcoded key/table fallback nahi rakhta",
      "keepalive.py" in shell and "PING_TABLE" not in shell and "sb_publishable_" not in shell)

diagnostic = read("edge-check.html")
check("public diagnostic PIN input/comparison aur raw response output nahi rakhta",
      'type="password"' not in diagnostic
      and "JSON.stringify(j" not in diagnostic
      and "innerHTML" not in diagnostic
      and "/rest/v1/rpc/tw_keepalive_ping" in diagnostic)

pin_sql = read("supabase/set-pin.sql")
check("PIN setup private placeholders use karta hai aur hash return nahi karta",
      "REPLACE_WITH_PRIVATE_PIN" in pin_sql
      and "REPLACE_WITH_PRIVATE_SALT" in pin_sql
      and "value->>'hash' as hash" not in pin_sql
      and "REPLACES the existing entry PIN" in pin_sql)

hardening = read("supabase/production-hardening.sql")
check("hardening open insert band karta hai par public CRUD preserve rakhta hai",
      "coalesce(with_check, '') = 'true'" in hardening
      and "create policy tw_rows_write on public.tw_rows" in hardening
      and "revoke delete, truncate, trigger, references on public.%I from %I" in hardening)
check("security-invoker allocation RPC compatibility preserve hai",
      "revoke execute on function public.tw_allocate_payment" not in hardening
      and "tw_allocate_payment is SECURITY INVOKER" in hardening)
check("health heartbeat append-only aur browser se revoked hai",
      "insert into public.tw_sync_log" in hardening
      and "delete from public.tw_sync_log" not in hardening
      and "revoke execute on function public.tw_keepalive_heartbeat() from %I" in hardening)

backup = read("supabase/backup-before-hardening.sql")
restore = read("supabase/restore-backup-20261218.sql")
check("backup public rows delete/truncate nahi karta",
      "delete from public." not in backup.lower()
      and "truncate table public." not in backup.lower()
      and "enable row level security" in backup)
check("restore nonempty target refuse karta hai aur triggers recover karta hai",
      "Restore refused" in restore
      and "disable trigger user" in restore
      and "enable trigger user" in restore
      and "Restore count mismatch" in restore)

guard = read("supabase/farmer-deletion-guard.sql").strip()
check("setup SQL copies canonical guard se synchronized hain",
      all(guard in read("supabase/" + name) for name in
          ("schema.sql", "private-mode.sql", "SETUP-ONE-PASTE.sql")))

# Search current tracked + untracked, non-ignored text files for the old public
# example credential material. Git history is intentionally not rewritten.
paths = subprocess.run(
    ["git", "ls-files", "-co", "--exclude-standard", "-z"],
    cwd=ROOT, check=True, stdout=subprocess.PIPE,
).stdout.decode().split("\0")
needles = (
    b"969" + b"387",
    b"7d5b73202b2819c263fc0c8dcd865d78bd" + b"19cef41352322a2880ac310de0502d",
)
leaks = []
for relative in paths:
    if not relative:
        continue
    data = (ROOT / relative).read_bytes()
    if b"\0" in data:
        continue
    if any(needle in data for needle in needles):
        leaks.append(relative)
check("purane public example PIN/hash current files se hataye gaye hain", not leaks)

print(f"PASS: {passed} hardening shape checks")
