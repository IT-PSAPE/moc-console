# MOC API

Every server-side function on the MOC platform. Deployed as its own Vercel
project at `api.psape.co.za`; MOC Console and MOC Request ship no server code
and hold no server secrets.

See [ADR-0008](../../docs/adr/0008-extract-moc-api-app.md) for why this exists.

## Endpoints

| Path | Caller | Auth |
| --- | --- | --- |
| `POST /api/platform/{capability}` | MoC SDK | operation-specific public/session/workspace permission |
| `/api/auth/*` | MoC SDK | signed proxy + host-only session cookie |
| `/api/storage/*` | MoC SDK/media player | object ownership or intentional public broadcast reference |
| `GET /api/public/broadcasts/{id}/events` | Broadcast SDK | scoped public revision stream |
| `POST /api/notify/request` | MOC Request (browser) | stored request ID + tracking code |
| `POST /api/notify/booking` | MOC Request (browser) | stored booking ID + tracking code |
| `POST /api/notify/venue-booking` | MOC Request (browser) | stored venue booking ID + tracking code |
| `POST /api/public/submissions` | MOC Request tracking page | tracking code (lookup) |
| `PATCH /api/public/submissions` | MOC Request tracking page | tracking code + optimistic version (update) |
| `DELETE /api/public/submissions` | MOC Request tracking page | tracking code + optimistic version (delete) |
| `POST /api/notifications/requests` | external senders | HMAC `X-Signature` |
| `POST /api/notifications/bookings` | external senders | HMAC `X-Signature` |
| `POST /api/notifications/assignment` | MOC Console (browser) | HttpOnly MoC session cookie |
| `POST /api/notifications/internal/stream-created` | MOC Console (browser) | HttpOnly MoC session cookie |
| `POST /api/notifications/internal/meeting-created` | MOC Console (browser) | HttpOnly MoC session cookie |
| `POST /api/youtube/oauth/{exchange,refresh,revoke}` | MOC Console (browser) | HttpOnly MoC session cookie + workspace permission |
| `* /api/youtube/v3/*` | MOC Console (browser) | HttpOnly MoC session cookie + workspace permission |
| `POST /api/zoom/oauth/{exchange,refresh,revoke}` | MOC Console (browser) | HttpOnly MoC session cookie |
| `* /api/zoom/v2/*` | MOC Console (browser) | HttpOnly MoC session cookie + workspace permission |
| `POST /api/telegram/webhook` | Telegram | webhook secret |
| `POST /api/cron/{job}` | Supabase Cron | dedicated bearer secret and opt-in flag |
| `GET /api/health` | deployment monitor | none |

Supabase Cron schedules the weekly archive (Mondays 00:00 UTC), notification maintenance
(daily 01:00 UTC), provider sync (daily 09:00 UTC), and scheduled-message delivery
and Console push processing (every minute). These schedules stay disabled until
`MOC_ENABLE_SUPABASE_JOBS` is enabled during cutover.
Telegram calls exactly one webhook URL per bot, and that registration lives in
Telegram, not in this repo or in Vercel. After the API changes host, or when
the bot stops answering `/start` and group commands, re-register it from
`apps/api` with `npm --workspace moc-api run telegram:webhook`; add `-- --info`
to only inspect the current registration. Pending updates are redelivered once
the URL answers 200.


Request and booking database triggers create durable notification-outbox rows in
the same transaction as the source write. The Request PWA wakes the pending
created event with a keepalive request containing the returned ID and tracking code;
it cannot inject a workspace, destination, or message payload. Signed external
endpoints have the same record-derived boundary.

## Public submission management

Anyone holding a tracking code can view its submission. Requests stay editable
and deletable until completed or archived. Equipment bookings can be changed
while booked and before their planned checkout. Venue bookings can be changed
while booked or approved and before their start. Editing an approved venue
booking sends it for a new decision. The public browser calls same-origin SDK
routes without a backend service credential. New codes contain 12 hexadecimal
characters. Existing 6-character codes remain valid.

`POST`, `PATCH`, and `DELETE /api/public/submissions` enforce exact request
shapes, a 32 KiB body limit, exact-origin CORS, fail-closed rate limiting, and
type/prefix matching. Mutations use `updatedAt` for optimistic concurrency, so
an older browser cannot overwrite a newer change. Each update or deletion and
its requester-originated notification outbox row commit in the same database
transaction; an immediate delivery failure is retried by the scheduled notification worker.

The public URL is rewritten internally to the existing `/api/notify/[kind]`
function. This keeps the deployment within the Vercel function budget without
changing the browser-facing contract.

## Destination overrides

The two `internal/*-created` endpoints accept an optional `destinations`
array of `{ groupChatId, threadId }`. When present and non-empty it **replaces**
the workspace's configured `notification_routes` for that one notification, and
works even when no route is configured for the event.

Destinations come from a browser, so `dispatchEvent` re-validates every one
against `telegram_groups` for that workspace: the group must be active and not
removed, and a non-null `threadId` must name an existing, open topic on it.
Anything else is dropped. If every requested destination fails validation the
dispatcher logs a delivery failure rather than failing silently — the caller
explicitly asked for delivery, so silence would look like the notification
vanished.

An override changes *where* a notification goes, never *what it says*: the
template and token rendering are identical either way.

## Signed notification ingest

External senders may `POST` to `/api/notifications/requests` or
`/api/notifications/bookings`. The JSON body may contain only `event_type`,
the matching UUID (`request_id` or `booking_id`), and an optional `status`
(maximum 64 characters); its canonical form must be no larger than 8 KiB.

Every request requires these headers:

- `X-Notification-Timestamp`: a 10-digit Unix timestamp in seconds, accepted
  only within five minutes of the API clock.
- `X-Notification-Nonce`: a UUID (v1–v5), used once and retained for ten
  minutes to prevent replay.
- `X-Signature`: a 64-hex-character HMAC-SHA256 digest. Case is ignored.

Sign the UTF-8 bytes of
`${timestamp}.${nonce}.${canonicalJson(body)}` with `NOTIFICATIONS_INGEST_SECRET`.
`canonicalJson` recursively sorts object keys lexicographically, uses compact
JSON without whitespace, preserves array order, escapes strings with
`JSON.stringify`, and rejects non-JSON values. A replay returns `409`; a
malformed, missing, or expired signing value returns `401`. If the nonce store
is unavailable, the API returns `503` rather than accepting a request it cannot
replay-protect.

## Provider proxy routing

`/api/youtube/v3/*` and `/api/zoom/v2/*` are one `[...path]` function each, but
this deployment hands such a function **only a single path segment** — a request
for a nested provider route (`liveBroadcasts/bind`, `meetings/{id}`,
`users/me/meetings`) 404s at the platform before any code runs, and a 404 has no
CORS headers, so the browser reports it as a preflight failure rather than a
missing route.

The `rewrites` in [vercel.json](vercel.json) therefore point every provider path
at a single-segment URL (`_proxy`) and carry the real path in a `rewrittenPath`
query parameter. Callers which already use the collapsed path send
`providerPath` instead. `authorizeProviderRoute` accepts either parameter and
applies the same method, path and permission rules to both, so the parameter
grants nothing a direct call would not. It is never forwarded upstream.

Adding a real file per nested route would also work, but the entrypoints are
consolidated to keep routing and authorization policy in one place.

## CORS

Browser calls arrive cross-origin and carry a session plus workspace context in
cookies and workspace headers (`x-moc-workspace`), so `ALLOWED_ORIGINS` is an exact allow-list
and the API echoes the caller's origin — never `*`. Unset means no browser
origin is allowed. Telegram and scheduler requests send no `Origin` and are unaffected.
Public submission management additionally requires an allowed `Origin`; it is
intentionally a browser-only bearer-code boundary.

Set `ALLOWED_ORIGINS` to the exact deployed origins for Console, Request Portal,
and Broadcast before pointing the apps at the API. The production Request Portal
serves both `https://request.psape.co.za` and `https://moc-request.vercel.app`.
Include both origins so users opening the Vercel URL can load categories and
continue their drafts. Configure the Console sign-in origins separately through
`MOC_AUTH_TRUSTED_ORIGINS`.

After deploying a change to `ALLOWED_ORIGINS`, run
`node apps/api/scripts/check-request-portal-origins.ts` from the repo root. It
checks the public submissions API through both production portal URLs and
verifies that an unlisted origin is rejected.

## Environment

See [.env.example](.env.example) and the [migration runbook](../../docs/supabase-cutover.md).
The API uses server-only Supabase PostgreSQL/S3 credentials and hosts Better Auth directly. Backend credentials stay in server-only environment variables.
Authentication uses opaque host-only HttpOnly cookies through app-origin rewrites.

## Local development

```bash
npm run dev:api
```

Runs the local Node/Vite API on port 3001. Handler and imported operation changes
reload through Vite's module runner without restarting the API. Frontend Vite servers proxy same-origin
`/api/*` requests here. Set `MOC_API_PROXY_TARGET=http://127.0.0.1:3001` in
the frontend app's `.env.local`, and add that app's origin to `ALLOWED_ORIGINS`.
Deployed frontends use their Vercel `/api/*` rewrites.

The local API loads configuration from the ignored `apps/api/.env.local`.
For Vercel-specific development behavior, use `npm run dev:api:vercel` instead.
That launcher temporarily links `.env.local` as `.env` for the Vercel CLI and
removes the link on shutdown; it never copies or prints the values.

Creating and managing requests, equipment bookings and venue bookings use
the shared SDK and API. The API must be running for all application data access.

The Vercel launcher pins the CLI version and deliberately avoids an
API-local `dev` script: Vercel treats that script as its application
development command, which would recursively invoke itself.

## Health and request correlation

`GET /api/health` is a cache-disabled liveness/readiness probe. It returns
`200` only when the API's core server configuration is present and `503` when
it is not; it never reveals environment values. Responses include
`X-Request-Id`, and the function emits one structured request log with that ID,
route, method, status, duration, and deployment identifier. Set a monitor to
probe this endpoint after each deployment.

## Edge abuse protection

Rate limiting must be enforced by the deployed edge/WAF as well as any API
guard. Configure Vercel WAF rate rules for the public notification wake,
signed-ingest, Telegram webhook, OAuth mutation, and provider-proxy routes.
Use separate rules for read and write proxy methods, begin with the limits in
the API's `RATE_LIMIT_POLICIES`, and alert on blocks or sustained `429`s. This
cannot be configured safely in this repository because the production Vercel
project is not linked here; apply and verify the rules in that project's
dashboard before production rollout.

## Layout

```
api/         deployable Vercel entrypoints; related routes share dynamic routers
public/      minimal static output required by Vercel's Other preset
server/      handlers and shared library: platform operations, auth-guard, cors, http,
             telegram, zoom/youtube oauth, notifications/{dispatch,enrich,…}
```

`server/http.ts` holds the `ApiRequest`/`ApiResponse` shapes every handler is
written against, plus `headerValue`/`normaliseHeaders`. The message templates
themselves live in `@moc/notifications`, shared with the console's settings UI.

## Scheduled messages

`GET/POST /api/telegram/scheduled-messages` uses the Console session and current
workspace `can_update` permission. It returns named templates, schedules and
unexpired occurrences, or accepts `template.save`, `template.delete`, `schedule.create`,
`occurrence.edit`, `occurrence.send`, and `commands.sync`. Telegram management
and attendance use the same service-only transactional RPCs. Participant
responses require the sender's linked identity and snapshotted roster membership.

The scheduled-message worker runs every minute. It materializes an upcoming
delivery window, queues messages due at the configured local date and time,
cleans expired keyboards and retries edits. Workspace editors can also use Send
now. Reads and writes enforce expiry immediately.

Deploy only after the Supabase schema and worker configuration in
[the deployment guide](../../docs/supabase-cutover.md) have been verified.
Groups should have the bot as an administrator for reliable
command-origin ephemeral replies. Management and time input have **no DM
fallback**; users restart disappeared ephemeral sessions.

Telegram command menus include the configured public commands plus the sender's
permitted commands. `register_group` and `register_topic` require workspace
`can_manage_roles` (Admin); `manage_messages` requires `can_update` (Admin/Editor).
Every handler rechecks permissions, including manually typed commands. Telegram
administrator status alone grants no MOC permissions. Restricted command
definitions live in `server/telegram-command-menu.ts`; other configured commands
remain public. Sync also removes legacy public registrations of these restricted
commands, preserving unrelated commands. It updates the default-language menus;
separately configured Telegram language-specific menus are not managed here.

Use **Sync Telegram commands** after deploying to refresh existing groups. The
daily worker and account linking also refresh menus, as do group/topic registration
and adding the bot. Before a group is registered, the linked MOC Admin adding the
bot gets the registration commands; message management appears after registration.
In older unregistered groups without a new bot-membership event, an Admin can type
`/register_group <workspace-slug>` directly to register and refresh the menu.
