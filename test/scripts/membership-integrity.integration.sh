#!/usr/bin/env bash
# Socket-only disposable cluster; never targets an application database.
set -euo pipefail
root_dir="$(cd "$(dirname "$0")/../.." && pwd)"
membership_dir="$(mktemp -d "${TMPDIR:-/tmp}/moc-membership.XXXXXX")"
cleanup() {
  pg_ctl -D "$membership_dir/data" stop -m immediate >/dev/null 2>&1 || true
  python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1], ignore_errors=True)' "$membership_dir"
}
trap cleanup EXIT
mkdir "$membership_dir/socket"
initdb -D "$membership_dir/data" --no-locale --encoding=UTF8 >/dev/null
pg_ctl -D "$membership_dir/data" -o "-h '' -k $membership_dir/socket -p 5432" -l "$membership_dir/postgres.log" start >/dev/null
membership_socket="$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1],safe=""))' "$membership_dir/socket")"
membership_database="postgresql://$(id -un)@localhost/postgres?host=${membership_socket}&port=5432"
"$root_dir/neon/database/build-fresh-database.sh" "$membership_database" >"$membership_dir/bootstrap.log" 2>&1 || { cat "$membership_dir/bootstrap.log"; exit 1; }
for migration in request-assignee-integrity workspace-manager-integrity; do
  psql "$membership_database" --quiet --no-psqlrc --single-transaction -v ON_ERROR_STOP=1 -f "$root_dir/neon/database/$migration.sql"
  psql "$membership_database" --quiet --no-psqlrc --single-transaction -v ON_ERROR_STOP=1 -f "$root_dir/neon/database/$migration.sql"
done
psql "$membership_database" --quiet --no-psqlrc -v ON_ERROR_STOP=1 -c 'SELECT version()'
cd "$root_dir"
MOC_TEST_DATABASE_URL="$membership_database" DATABASE_URL="$membership_database" npm test -- \
  test/apps/api/server/platform/request-assignee-integrity.integration.test.ts \
  test/apps/api/server/platform/workspace-manager-integrity.integration.test.ts \
  test/apps/api/server/platform/telegram-unlink-integrity.integration.test.ts \
  test/apps/api/server/platform/requests.test.ts \
  test/apps/api/server/platform/workspaces-users-notifications.test.ts
