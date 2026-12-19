#!/usr/bin/env python3
"""Manual, read-only deployed Edge smoke test.

Required environment: SUPABASE_URL and SUPABASE_ANON_KEY (publishable/anon only).
Optional EDGE_FUNCTIONS: comma-separated subset of the three known slugs.

For each function this checks POST ping and POST farmers with NO PIN. It never
uses a valid PIN, never writes, and never prints farmer data or upstream bodies.
Run manually in an authorized environment; it is not part of the local suite.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

ALLOWED = {"tw-api", "smooth-function", "smooth-responder"}
REQUIRED_ACTIONS = {"ping", "farmers", "write-farmer", "write-entry"}


def call(base, slug, action, key):
    url = f"{base}/functions/v1/{slug}?action={action}"
    request = urllib.request.Request(
        url,
        data=b"{}",
        method="POST",
        headers={
            "apikey": key,
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            status = response.status
            raw = response.read(4096)
    except urllib.error.HTTPError as error:
        status = error.code
        raw = error.read(4096)
    try:
        payload = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        payload = None
    return status, payload


def main():
    base = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    key = os.environ.get("SUPABASE_ANON_KEY", "").strip()
    parsed = urllib.parse.urlsplit(base)
    if (parsed.scheme != "https" or not parsed.hostname
            or not parsed.hostname.endswith(".supabase.co")
            or parsed.username or parsed.password or parsed.query or parsed.fragment):
        print("❌ SUPABASE_URL must be a plain https://PROJECT_REF.supabase.co URL")
        return 2
    if not key:
        print("❌ SUPABASE_ANON_KEY is required (publishable/anon only)")
        return 2

    requested = [part.strip() for part in os.environ.get(
        "EDGE_FUNCTIONS", "tw-api,smooth-function,smooth-responder").split(",") if part.strip()]
    if not requested or any(slug not in ALLOWED or not re.fullmatch(r"[a-z0-9-]+", slug)
                            for slug in requested):
        print("❌ EDGE_FUNCTIONS contains an unknown function slug")
        return 2

    failures = 0
    for slug in requested:
        try:
            ping_status, ping = call(base, slug, "ping", key)
            ping_ok = (ping_status == 200 and isinstance(ping, dict)
                       and ping.get("ok") is True
                       and REQUIRED_ACTIONS.issubset(set(ping.get("actions") or [])))
            print(f"{slug}: ping HTTP {ping_status} — {'OK' if ping_ok else 'FAIL'}")

            # Deliberately no PIN. A secured function must reject before any
            # farmer query; no valid credential or production write is used.
            denied_status, denied = call(base, slug, "farmers", key)
            denied_ok = (denied_status == 403 and isinstance(denied, dict)
                         and denied.get("ok") is False and "farmers" not in denied)
            print(f"{slug}: no-PIN farmers HTTP {denied_status} — {'OK' if denied_ok else 'FAIL'}")
            if not ping_ok or not denied_ok:
                failures += 1
        except Exception as error:
            # Do not echo URLs, headers, response bodies, or internal details.
            print(f"{slug}: network/protocol FAIL ({type(error).__name__})")
            failures += 1

    print(f"Edge smoke: {len(requested) - failures}/{len(requested)} functions passed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
