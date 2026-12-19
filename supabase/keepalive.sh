#!/usr/bin/env bash
# TRACTOR WALA — read-only Supabase health check (no farmer table access).
# Requires supabase/keepalive.sql and these environment variables:
#   SUPABASE_URL, SUPABASE_ANON_KEY (publishable/anon key only)
# Optional ignored local file: supabase/keepalive.env
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$HERE/keepalive.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$HERE/keepalive.env"
  set +a
fi
: "${SUPABASE_URL:?SUPABASE_URL is required}"
: "${SUPABASE_ANON_KEY:?SUPABASE_ANON_KEY is required}"
exec python3 "$HERE/keepalive.py" "$@"
