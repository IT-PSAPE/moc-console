# Tests

Automated tests and their fixtures live here, mirroring the production paths:

```text
apps/api/server/cors.ts                  → test/apps/api/server/cors.test.ts
packages/notifications/src/templates.ts → test/packages/notifications/src/templates.test.ts
```

Run commands from the repository root:

```sh
npm test                      # All Vitest tests
npm run test:api              # API tests only
npm test -- test/apps/console  # One app
npm test -- test/packages/ui   # One package
npm run lint:test             # Test TypeScript/TSX lint checks
```

Vitest runs the TypeScript and TSX suites under Node.js with an explicit UTC test timezone.
Module mocks are isolated per test file.

Tests import production modules using relative paths into `apps` or `packages`.
Test-only helpers stay beside the tests that use them. Add new tests here rather
than beside production code. CI bootstraps a disposable PostgreSQL 18 database,
then runs builds, the full test suite, a separate auth contract, and lint.

Set `MOC_TEST_DATABASE_URL` to a disposable local database to enable Neon domain
and role integration tests. Set `MOC_AUTH_TEST_DATABASE_URL` to a separate local
database for the auth contract. See [migration verification](../docs/vercel-neon-migration.md).

The browser regression script is in `scripts/date-time-fields.browser-test.js`
inside this folder; its header describes the isolated Playwright session.
Neon schema, authorization and worker tests live in `test/neon`.
PostgreSQL integration tests use disposable local databases and never require
the hosted database.

## Browser regression gate

The development dependency pins `@playwright/cli`. The same smoke checks run
locally and in CI against production builds, with the deployment headers and
intercepted SDK responses. The preview server rejects unhandled API requests.

```sh
npm run build:console
npx --no-install playwright-cli install-browser chrome --with-deps
npm run test:browser

VITE_WORKSPACE_ID=00000000-0000-4000-8000-000000000001 npm run build:request
npm run test:browser -- request

npm run build:broadcast
npm run test:browser -- broadcast

npm run test:browser -- property-controls
```

The isolated server uses loopback port 5188 and stops on exit. If that port is
already in use, stop that preview or select another: `MOC_BROWSER_PORT=5198 npm run test:browser`.
The browser session is also closed on exit; it uses its own ephemeral context.
Unexpected API operations fail the fixture contract. Screenshots go to
`output/playwright`; CI uploads those and `output/quality` on failure.

Coverage includes save failure/retry and draft retention, transient session
failure/retry, stale-data recovery, independent checklist rename/collapse,
phone reflow and navigation, settings, populated requests/bookings and QR print
under CSP. Only the operating-system print dialog is stubbed; the app's popup
listeners, document, QR image and inherited policy execute normally. External
HTTPS image fetch policy is checked with an intercepted image host; CORS still
applies to real hosts. Real camera hardware and provider effects remain separate
verification boundaries.

Request checks cover validation focus, touch retry after a submission failure,
and draft identity across a retry and a reopened form. Broadcast checks play
local fixture audio and exercise pause and skip while a media source buffers.

The Console gate also runs the focused creation, editor navigation, workspace
switch, permission, cache recovery, filter accessibility, settings, authentication,
form and Broadcast recovery, and scheduled-message browser regressions. Recovery
checks use ordinary pointer and emulated touch actions, retained failure drafts,
and held replies to exercise pending input and uncertain creation outcomes.
Request runs its protocol, view and Telegram checklist concurrency checks
alongside the submission and tracking gate. Shared controls have a
production fixture matrix at 1440, 1024, 768, 481, 390 and 320 pixels in both
themes. The property-controls command builds its isolated fixture automatically.

Use UTF8 when initializing disposable PostgreSQL databases, for example
`initdb -E UTF8 --locale=C`. Unicode payload limits are verified against the
same character semantics as the application database.

The legacy notification destination rehearsal requires its own disposable local
database. Bootstrap it with `neon/database/build-fresh-database.sh`, set
`MOC_NOTIFICATION_LEGACY_TEST_DATABASE_URL` to that database, and run
`npm test -- test/apps/api/server/notifications/destination-review.legacy.integration.test.ts`.
The fixture reinstates the old foreign key, seeds historical deliveries, and
reapplies the current migration. Its database is separate from the regular test
database because the fixture changes the schema.
