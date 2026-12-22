# MoC Console Supabase cutover

The Console, Request and Broadcast apps still use the same API and domain
contracts. Supabase hosts PostgreSQL, private storage and Cron. Better Auth runs
inside the API and stores sessions in Supabase PostgreSQL. This is not a change
to Supabase Auth or a reason to issue different MoC user UUIDs.

## Rehearse before switching production

1. Provision an empty MoC Supabase rehearsal project. Follow the bootstrap and
   role setup under [supabase/](../supabase/). Do not run it against the older
   Supabase production database. For the legacy source, use the prepared import and
   finalization modes; do not start from the fresh finalized baseline.
2. Set `SUPABASE_DATABASE_URL` to the server-only runtime role connection
   string with TLS, not the administrator URL or a browser API key. Set
   `SUPABASE_AUTH_DATABASE_URL` to a direct connection or Supavisor transaction pooler, with the
   Auth login role configured to default to the moc_auth schema. Keep `regions` in
   [the API's Vercel config](../apps/api/vercel.json) matched to the database region:
   each request makes many sequential queries. Configure Google OAuth, Better Auth and exact API origins
   from [the environment template](../apps/api/.env.example).
3. Enable the S3 protocol and configure the API with the project’s endpoint,
   region and access keys. Keep `avatars`, `media` and `broadcast-media` private.
   Provision or verify the private buckets with the SQL referenced in the
   Supabase README. The existing broadcast upload limit is 500 MiB; Supabase
   Free projects cap files at [50 MB](https://supabase.com/docs/guides/storage/uploads/file-limits).
   Verify project and bucket limits against the app limit and source inventory
   before switching; do not silently reduce the working limit. Never copy
   pending multipart sessions to the new provider.
4. Point **isolated** previews of all three frontends at the preview API. The
   Vercel rewrite targets in the source are production defaults; use separate
   preview routing before using a preview to test isolation. Keep scheduled
   jobs off and do not reuse production webhook, Telegram or Web Push secrets
   in rehearsal. Test approved and uninvited sign-in, workspace roles, public
   request/booking submit and tracking, event/checklist permissions, media
   upload and range playback, and private broadcast separation. Verify an imported
   email/password account keeps its UUID, and test Google separately. Existing
   accounts sign in again; existing sessions are not copied.
5. Inventory the actual production sources, including storage. The old Supabase
   schema is not interchangeable with the newer contract. For data on Neon,
   use a consistent export and an audited, schema-aware import of application and
   Better Auth data; reconcile row counts, primary/foreign keys, roles, sequence
   high-water marks, and browser-visible attachment links. If records also
   exist only in the legacy Supabase deployment, reconcile them separately
   before cutover. Transfer S3 objects with original keys and verify sizes and
   digests. For Supabase destination uploads, set the distinct `MOC_STORAGE_TARGET_*`
   values for the new project (ref, region, API key and S3 key pair), and keep the
   legacy source locked to its existing project ref. Reconcile the final inventory
   before using the registration step to rewrite content URLs. Do not sync
   sessions, active upload jobs, or pending deliveries
   blindly; resolve those in the cutover checklist.

## Scheduler and cutover

Enable Supabase Cron and pg_net in the intended project. Add `moc_api_origin`
and `moc_api_cron_secret` to its Vault. The latter must match the API’s
`MOC_SUPABASE_CRON_SECRET`. Run
[`scripts/configure-supabase-cron.sql`](../scripts/configure-supabase-cron.sql)
only at cutover; it schedules the six existing workers against the API. Review
Cron runs and HTTP responses separately. The API gate
`MOC_ENABLE_SUPABASE_JOBS` must remain off until the legacy jobs are disabled
and queue ownership is confirmed. Single-scheduler operation matters because
these workers can send real messages and delete expired media.

Freeze or drain source writes, recheck parity, record rollback settings, and
only then switch the API and start the new jobs. Keep the old site/database and
storage intact. If a rollback is needed after accepting writes, reconcile those
writes before pointing the app back. Merely merging this PR does not authorize
the production data transfer, job switch, or deletion of source data.

References: [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres),
[Storage S3 support](https://supabase.com/docs/guides/storage/s3/compatibility),
[Supabase Cron](https://supabase.com/docs/guides/cron/quickstart).
