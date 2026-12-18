#!/usr/bin/env bash
# Local-only regression suite. Never points at a production project.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
if [ ! -d tools/test/node_modules/@electric-sql/pglite ]; then
  echo "Missing test dependency: run npm ci --prefix tools/test" >&2
  exit 2
fi
node tools/test/sql_guard_test.mjs
node tools/test/sql_hardening_test.mjs
node --experimental-transform-types tools/test/edge_behavior_test.mjs
python3 tools/test/edge_shape.py
python3 tools/test/hardening_shape.py
python3 tools/test/edge_live_smoke_test.py
node tools/test/farmer_delete_test.js
TW_TEST_BUILT=1 node tools/test/farmer_delete_test.js
