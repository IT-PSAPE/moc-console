#!/usr/bin/env bash
set -euo pipefail
case "${1:-}" in
  --apply|--upgrade|--verify|--prepare-legacy|--finalize-legacy) ;;
  *) echo "Usage: PGSERVICE=<service> $0 --apply|--upgrade|--verify|--prepare-legacy|--finalize-legacy" >&2; exit 2 ;;
esac
if [ "$#" -ne 1 ]; then exit 2; fi
if [ -z "${PGSERVICE:-}" ] && [ -z "${PGHOST:-}" ]; then
  echo 'Select an explicit target through PGSERVICE or PGHOST (do not pass a password on the command line).' >&2
  exit 2
fi
script_dir="$(cd "$(dirname "$0")" && pwd)"
# Complete generation before connecting. A generator failure must never allow
# psql to commit a truncated stream of migrations.
migration="$(node "$script_dir/platform-schema.mjs" "$1")"
PGSSLMODE="${PGSSLMODE:-verify-full}" psql --no-psqlrc --single-transaction --set ON_ERROR_STOP=1 --file=- <<< "$migration"
