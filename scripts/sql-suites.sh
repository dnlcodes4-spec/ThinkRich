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
# Usage: scripts/sql-suites.sh [suite_name ...]   (no names = every suite)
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

# Guard: nothing may end or escape the wrapper transaction. Reject, outside
# dollar-quoted bodies, any transaction-control statement, and any psql
# meta-command anywhere. A review aid, not a sandbox: the connection is still
# the database owner, so new suites and migrations are reviewed for this too.
guard() {
  awk -v f="$1" '
    { line = tolower($0) }
    line ~ /^[[:space:]]*\\/ { print f ":" NR ": psql meta-command"; bad = 1 }
    {
      # Statements only: "end;" ends a transaction, a CASE expression "end" does not.
      if (!inside && (line ~ /^[[:space:]]*(commit|abort|end|begin|rollback)([[:space:]]+(work|transaction))?[[:space:]]*;/ \
          || line ~ /^[[:space:]]*(start[[:space:]]+transaction|savepoint[[:space:]]|release[[:space:]]|rollback[[:space:]]+to[[:space:]]|prepare[[:space:]]+transaction)/)) {
        print f ":" NR ": transaction control outside a function body"; bad = 1
      }
      n = gsub(/\$\$/, "&", line); if (n % 2 == 1) inside = !inside
    }
    END { exit bad }
  ' "$1"
}

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
failed=0
suites=()
if [ $# -gt 0 ]; then
  for n in "$@"; do
    f="supabase/tests/${n%.sql}.sql"
    [ -f "$f" ] || { echo "No suite $f" >&2; exit 2; }
    suites+=("$f")
  done
else
  suites=(supabase/tests/*.sql)
fi

blocked=0
for m in "${pending[@]+"${pending[@]}"}"; do guard "$m" || blocked=1; done
for t in "${suites[@]}"; do
  # The suite's own opening begin/closing rollback are stripped below; check the rest.
  grep -vE '^(begin|rollback);[[:space:]]*$' "$t" > "$work/check.sql"
  guard "$work/check.sql" | sed "s#$work/check.sql#$t#" && continue
  blocked=1
done
if [ "$blocked" -ne 0 ]; then
  echo "Refusing to run: the files above could end the wrapper transaction." >&2
  exit 1
fi

for t in "${suites[@]}"; do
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
    # Terse errors: the message only, never DETAIL/CONTEXT, which can quote
  # production row values into CI logs.
  if out="$(psql -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=terse -f "$work/$name.sql" 2>&1)"; then
    echo "PASS $name"
  else
    echo "FAIL $name"
    grep -E 'ERROR' <<<"$out" | head -3 | sed 's/^/    /'
    failed=$((failed + 1))
  fi
done

if [ "$failed" -gt 0 ]; then
  echo "$failed suite(s) failed."
  exit 1
fi
echo "All suites passed."
