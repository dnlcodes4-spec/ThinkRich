#!/usr/bin/env bash
# Runs every SQL suite in supabase/tests against the production database, each
# inside ONE transaction that is rolled back, so nothing persists.
#
# Migrations in this checkout that production has not recorded yet (a PR's new
# migration) are run first inside the same transaction, so a PR is tested
# against the schema it would ship. "Applied" = the newest migration file whose
# name (with or without its NNNN_ prefix) is in supabase_migrations.schema_migrations;
# every file numbered above it is pending.
#
# Env: PGPASSWORD (CI: the SUPABASE_DB_PASSWORD secret; locally read from
# DB_PASSWORD in .env.local). PGHOST / PGUSER / PGPORT have defaults below.
set -uo pipefail

cd "$(dirname "$0")/.."
export PGHOST="${PGHOST:-aws-0-eu-central-1.pooler.supabase.com}"
export PGPORT="${PGPORT:-5432}"
export PGUSER="${PGUSER:-postgres.jnkompitykukixbzmmkm}"
export PGDATABASE="${PGDATABASE:-postgres}"
export PGSSLMODE=require
if [ -z "${PGPASSWORD:-}" ] && [ -f .env.local ]; then
  PGPASSWORD="$(grep -E '^DB_PASSWORD=' .env.local | cut -d= -f2- | tr -d '"')"
  export PGPASSWORD
fi
if [ -z "${PGPASSWORD:-}" ]; then
  echo "No database password (set PGPASSWORD or DB_PASSWORD in .env.local)." >&2
  exit 2
fi

applied="$(psql -At -v ON_ERROR_STOP=1 -c 'select name from supabase_migrations.schema_migrations')" || {
  echo "Could not read applied migrations." >&2; exit 2; }

last_applied=0
for f in supabase/migrations/*.sql; do
  stem="$(basename "$f" .sql)"; num="${stem%%_*}"; tail="${stem#*_}"
  if grep -qxF -e "$stem" -e "$tail" <<<"$applied"; then
    n=$((10#$num)); [ "$n" -gt "$last_applied" ] && last_applied=$n
  fi
done

pending=()
for f in supabase/migrations/*.sql; do
  stem="$(basename "$f" .sql)"; num="${stem%%_*}"
  [ $((10#$num)) -gt "$last_applied" ] && pending+=("$f")
done
echo "Newest migration in production: $(printf '%04d' "$last_applied")"
if [ ${#pending[@]} -gt 0 ]; then
  echo "Pending, run inside each suite's transaction: ${pending[*]}"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
failed=0
for t in supabase/tests/*.sql; do
  name="$(basename "$t" .sql)"
  {
    echo "begin;"
    echo "set local statement_timeout = '10min';"
    for m in "${pending[@]+"${pending[@]}"}"; do cat "$m"; echo; done
    # Each suite has its own begin/rollback; this wrapper owns the transaction.
    grep -vE '^(begin|rollback);[[:space:]]*$' "$t"
    echo
    echo "rollback;"
  } > "$work/$name.sql"
  if out="$(psql -X -q -v ON_ERROR_STOP=1 -f "$work/$name.sql" 2>&1)"; then
    echo "PASS $name"
  else
    echo "FAIL $name"
    grep -E 'ERROR|DETAIL|CONTEXT' <<<"$out" | head -5 | sed 's/^/    /'
    failed=$((failed + 1))
  fi
done

if [ "$failed" -gt 0 ]; then
  echo "$failed suite(s) failed."
  exit 1
fi
echo "All suites passed."
