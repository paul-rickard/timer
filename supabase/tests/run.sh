#!/usr/bin/env bash
# Runs the migration + RLS tests against a throwaway local Postgres.
# Usage: ./supabase/tests/run.sh   (needs Postgres binaries: initdb, pg_ctl, psql)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}"
data="$(mktemp -d)"
port="${PG_PORT:-54329}"
"$bin/initdb" -D "$data" -U postgres >/dev/null
"$bin/pg_ctl" -D "$data" -o "-p $port -k $data" -l "$data/log" start >/dev/null
trap '"$bin/pg_ctl" -D "$data" stop >/dev/null; rm -rf "$data"' EXIT
psql=(psql -h "$data" -p "$port" -U postgres -v ON_ERROR_STOP=1 -q)
"${psql[@]}" -f "$here/supabase_shim.sql"
for f in "$here"/../migrations/*.sql; do "${psql[@]}" -f "$f"; done
"${psql[@]}" -f "$here/rls.sql"
