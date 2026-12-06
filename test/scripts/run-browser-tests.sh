#!/usr/bin/env bash
# The production build must exist. All API calls use isolated browser fixtures.
set -euo pipefail
app="${1:-console}"
case "$app" in
  console)
    entry_path=/equipment
    browser_cases=(
      console-quality
      console-date-filters
      console-filter-access
      create-forms
      console-profile-drafts
      console-form-recovery
      console-broadcast-recovery
      console-signout
      console-auth-admission
      console-workspace-authority
      console-oauth-lifecycle
      console-telegram-review
      console-interaction-races
      console-editor-guards
      console-checklists
      console-consumer-ui
      console-shared-surfaces
      scheduled-messages
      console-work-recovery
      console-civil-time
      console-equipment-kits
      console-equipment-detail
      console-request-links
      console-request-tracking
      console-request-assignments
      console-collection-states
    )
    ;;
  request)
    entry_path=/
    browser_cases=(request-quality request-views request-protocol request-checklist request-venue-recovery request-submission-recovery request-civil-time request-equipment-kits request-mini-app-booking)
    ;;
  broadcast)
    entry_path=/
    browser_cases=(broadcast-quality broadcast-captions)
    ;;
  property-controls)
    entry_path=/test/fixtures/property-controls/index.html
    browser_cases=(property-controls)
    ;;
  *) echo "Unknown browser test app: $app" >&2; exit 1 ;;
esac
mkdir -p output/playwright output/quality/workflow/kits output/quality/workflow/lookup
browser_session="$app-ci-$$"
preview_pid=""
browser_port="${MOC_BROWSER_PORT:-5188}"
browser_origin="http://127.0.0.1:$browser_port"
command_log="$(mktemp "${TMPDIR:-/tmp}/moc-browser-command.XXXXXX")"

run_playwright() {
  npx --no-install playwright-cli -s="$browser_session" "$@" 2>&1 | tee "$command_log"
  # Some run-code assertion failures are reported in the response with exit 0.
  if grep -qE '^### Error([[:space:]]|$)' "$command_log"; then
    return 1
  fi
}

cleanup() {
  npx --no-install playwright-cli -s="$browser_session" close >/dev/null 2>&1 || true
  rm -f "$command_log"
  if [[ -n "$preview_pid" ]]; then
    kill "$preview_pid" 2>/dev/null || true
    wait "$preview_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT
if curl --fail --silent "$browser_origin$entry_path" >/dev/null; then
  echo 'The requested port is already serving a preview; stop it before running isolated browser checks.' >&2
  exit 1
fi
if [[ "$app" == property-controls ]]; then
  node node_modules/vite/bin/vite.js build --config test/fixtures/property-controls/vite.config.ts
fi
preview_log="output/quality/$app-browser-preview.log"
node test/scripts/serve-browser-preview.mjs "$app" >"$preview_log" 2>&1 &
preview_pid=$!
for attempt in {1..50}; do
  if curl --fail --silent "$browser_origin$entry_path" >/dev/null; then break; fi
  if ! kill -0 "$preview_pid" 2>/dev/null; then cat "$preview_log"; exit 1; fi
  sleep 0.2
done
curl --fail --silent "$browser_origin$entry_path" >/dev/null
run_playwright open "$browser_origin$entry_path" --browser chrome
for browser_case in "${browser_cases[@]}"; do
  printf 'Running browser check %s\n' "$browser_case"
  run_playwright run-code --filename "test/scripts/$browser_case.browser-test.js"
  printf 'Passed browser check %s\n' "$browser_case"
done
