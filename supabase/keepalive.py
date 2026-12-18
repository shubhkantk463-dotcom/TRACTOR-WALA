#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""TRACTOR WALA — read-only Supabase keep-alive health check.

Run after supabase/keepalive.sql has installed tw_keepalive_ping().
Configuration comes only from environment variables or an ignored local
keepalive.env file. No service-role key, PIN, farmer data, or write request is
used. The RPC response contains only { ok, at }.

    python3 supabase/keepalive.py          # one health check
    python3 supabase/keepalive.py --json   # machine-readable output

Exit codes: 0 healthy, 1 paused/unavailable, 2 auth/configuration error,
3 network/timeout, 4 RPC/schema/other error. A successful HTTP response must
also contain JSON {"ok": true}; an error page is never treated as healthy.
"""
import datetime
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ENV_FILE = os.path.join(HERE, "keepalive.env")
STATE_OK = "OK"
STATE_PAUSED = "PAUSED"
STATE_KEY = "KEY_BAD"
STATE_NET = "NETWORK"
STATE_OTHER = "OTHER"


def load_env_file(path=ENV_FILE):
    values = {}
    try:
        with open(path, "r", encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip().strip('"').strip("'")
    except OSError:
        pass
    return values


def get_config():
    config = load_env_file()
    for key in ("SUPABASE_URL", "SUPABASE_ANON_KEY"):
        if os.environ.get(key):
            config[key] = os.environ[key]
    return config


def classify(status, body):
    raw = (body or "")[:500].lower()
    if status in (401, 403):
        return STATE_KEY, raw
    if status in (522, 523, 524, 502, 503, 504):
        return STATE_PAUSED, "HTTP %s: %s" % (status, raw)
    for word in ("paused", "suspend", "hibernat", "restoring", "provision"):
        if word in raw:
            return STATE_PAUSED, raw
    if status and status >= 400:
        return STATE_OTHER, "HTTP %s: %s" % (status, raw)
    return STATE_OTHER, raw


def health_check(url, key, timeout=20):
    endpoint = url.rstrip("/") + "/rest/v1/rpc/tw_keepalive_ping"
    payload = b"{}"
    request = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={
            "apikey": key,
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status = response.status
            body = response.read(4096).decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        status = error.code
        try:
            body = error.read(4096).decode("utf-8", "replace")
        except Exception:
            body = ""
    except Exception as error:
        return 0, str(error), time.monotonic() - started

    elapsed = time.monotonic() - started
    if status == 0:
        return status, body, elapsed
    if status in (200, 204):
        try:
            result = json.loads(body)
        except (TypeError, ValueError):
            return status, "health RPC returned invalid JSON", elapsed
        if not isinstance(result, dict) or result.get("ok") is not True:
            return status, "health RPC did not confirm ok=true", elapsed
        # Do not log or return the RPC payload; only its boolean health result.
        return status, "", elapsed
    return status, body, elapsed


def main():
    config = get_config()
    url = str(config.get("SUPABASE_URL", "")).strip().rstrip("/")
    key = str(config.get("SUPABASE_ANON_KEY", "")).strip()
    as_json = "--json" in sys.argv

    if not url or not key:
        message = "SUPABASE_URL and SUPABASE_ANON_KEY environment variables are required"
        print("❌ " + message)
        return 2

    status, detail, seconds = health_check(url, key)
    if status == 0:
        state = STATE_NET
    elif status in (200, 204) and not detail:
        state = STATE_OK
    else:
        state, detail = classify(status, detail)

    output = {
        "at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "state": state,
        "http": status,
        "ms": int(seconds * 1000),
    }
    # Avoid echoing upstream error bodies, which can contain internal details.
    if state != STATE_OK:
        output["message"] = {
            STATE_PAUSED: "project paused or temporarily unavailable; check Supabase dashboard",
            STATE_KEY: "publishable-key/authentication or RPC permission error",
            STATE_NET: "network or timeout error",
            STATE_OTHER: "health RPC/schema error; run supabase/keepalive.sql and check logs",
        }.get(state, "health check failed")

    if as_json:
        print(json.dumps(output, ensure_ascii=False, indent=2))
    else:
        print("%s | HTTP %s | %s ms" % (state, status, output["ms"]))
        if output.get("message"):
            print(output["message"])

    return {
        STATE_OK: 0,
        STATE_PAUSED: 1,
        STATE_KEY: 2,
        STATE_NET: 3,
    }.get(state, 4)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
