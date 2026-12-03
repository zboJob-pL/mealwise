#!/usr/bin/env bash
# Testy migracji i reguł RLS na zwykłym Postgresie (bez Dockera).
# Użycie: PGURL=postgres://user:pass@host:5432 supabase/tests/run.sh
# Bez PGURL używa lokalnego gniazda i bieżącego użytkownika (np. sudo -u postgres).
set -euo pipefail
cd "$(dirname "$0")/.."
DB=mealwise_test
conn() { if [ -n "${PGURL:-}" ]; then echo "${PGURL%/}/$1"; else echo "dbname=$1"; fi; }
psql_q() { psql "$(conn "$1")" -v ON_ERROR_STOP=1 -q -o /dev/null "${@:2}"; }
psql_q postgres -c "drop database if exists $DB" -c "create database $DB" 2>/dev/null
run() { psql_q "$DB" -f "$1"; }
run tests/supabase_stub.sql
for f in migrations/*.sql; do run "$f"; done
for f in tests/*_test.sql; do
  echo "== $f"
  if ! out=$(run "$f" 2>&1); then
    echo "$out"
    echo "BŁĄD: $f"
    exit 1
  fi
  echo "$out" | grep -v "^psql:.*ERROR\|^CONTEXT" || true
done
echo "OK: wszystkie testy bazy przeszły"
