#!/usr/bin/env bash
# Applies migrations from zero on a throwaway Postgres 16 (with a Supabase shim) and runs the SQL tests.
# With the Supabase CLI + Docker available, prefer `supabase db reset && supabase test db`.
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
DIR=$(mktemp -d); PORT=${PGPORT:-54399}
if [ "$(id -u)" = 0 ]; then
  chown postgres "$DIR"; RUN=(runuser -u postgres --)
else RUN=(); fi
trap '"${RUN[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"${RUN[@]}" "$PGBIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
"${RUN[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
PSQL=("$PGBIN/psql" -h "$DIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -c "create database stemcraft" >/dev/null
PSQL+=(-d stemcraft)
"${PSQL[@]}" -f tests/shim.sql
for f in migrations/*.sql; do echo "apply $f"; "${PSQL[@]}" -f "$f"; done
out=$("${PSQL[@]}" -f tests/rls.test.sql 2>&1) || { echo "$out" | grep -E "FAIL|ERROR"; exit 1; }
echo "$out" | grep -c PASS | sed 's/$/ assertions passed/'
