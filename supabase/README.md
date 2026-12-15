# MoC schema on Supabase PostgreSQL

The latest app keeps its Postgres contracts and Better Auth account UUIDs.
Supabase hosts the database; the app does not access it through PostgREST or
Supabase Auth. Private object bodies live in Supabase Storage. Do not apply the
old Supabase console schema or the Neon-specific bootstrap to this target.

## Move an existing legacy workspace

Do not run the fresh bootstrap against the source project. Use a separate,
initially empty target. For a live cutover, the old project stays untouched and
available for rollback; any migration input files are a temporary transfer, not
a recovery backup. Keep those files and imported password hashes out of logs,
public repositories, and messages. The importer never carries live sessions.

1. Run `PGSERVICE=moc-target ./supabase/migrate-platform.sh --prepare-legacy`
   to create the source-compatible target. This does not publish or activate it.
2. Produce the legacy export using reviewed table and source fingerprint
   extraction. Set `MOC_IMPORT_TARGET_DATABASE_URL` securely for the **target**,
   with `sslmode=verify-full` for a remote target. Generate a reviewable plan
   with `node neon/database/import-supabase-snapshot.mjs --snapshot <private-file> --plan <private-plan>`.
   After reviewing identity, counts, and target scope, use the same command with
   `--apply --confirm-replace-target` on the isolated target only. The importer
   verifies all source tables and writes a receipt in the same transaction.
3. Run `PGSERVICE=moc-target ./supabase/migrate-platform.sh --finalize-legacy`
   and then `--verify`. Finalization requires a completed import receipt and
   transactionally transforms notes, discussions, and schedules into the new
   contract. A finalized target cannot be reused for another legacy import.
4. Rehearse the same sequence on a disposable target. For the final pass, freeze
   writes and jobs on the source before the final approved extract, import into
   a newly prepared target, and validate both content and credentials again.
   Copy and verify media separately and use the production cutover checklist.

## Apply and verify

Use a **new, isolated MoC Supabase project**. Do not use the legacy MoC
Supabase instance or an unrelated project. Confirm the project reference in the
dashboard before connecting. Configure a libpq service for the direct database
or session pooler, use the Supabase CA for TLS, and provide the login password
via a private password file or secure environment injection.

```bash
PGSERVICE=moc-staging ./supabase/migrate-platform.sh --apply
PGSERVICE=moc-staging ./supabase/migrate-platform.sh --verify
PGSERVICE=moc-staging psql --no-psqlrc --single-transaction \
  --set ON_ERROR_STOP=1 --file=supabase/provision-service-roles.sql
PGSERVICE=moc-staging psql --no-psqlrc --single-transaction \
  --set ON_ERROR_STOP=1 --file=supabase/provision-storage-buckets.sql
```

The bootstrap applies versions `202612060001` through `202612150001` in one transaction, including the
request-links, discussion, bookings, scheduling, broadcast, storage metadata
and invitation migrations. It records the version after the schema is in place,
refuses an already-populated application database, and checks tables, functions,
grants and the Supabase API roles. A second apply is deliberately refused;
use `--verify` instead. For local verification only, set `PGHOST`, `PGPORT`,
`PGUSER`, `PGDATABASE`, and `PGSSLMODE=disable` for disposable PostgreSQL.

For an existing platform database, run `./supabase/migrate-platform.sh --upgrade`
and then `--verify` using the same explicit target and migration owner. Version
`202612060002` adds equipment kits, booking substitutions and partial-checkout
records. Version `202612080001` adds event-based scheduling. Version `202612120001`
adds checklist members, backfills existing assignees and supports editing sessions
in activity history. Version `202612150001` saves provider creations with their form values and shares them with members who can create; it clears earlier per-person receipts. Apply these upgrades before deploying the API that uses them.

The compiler reads the reviewed SQL from `neon/database` to avoid two diverging
copies of the same domain schema. It changes worker access from cluster-wide
`BYPASSRLS` to table-level policies, keeps extension-owned functions out of the
app's API allowlist, and strips project default public API access from app
objects. Avoid editing historical included inputs in subsequent releases:
add a new numbered SQL migration for schema changes and verify the ledger.

In a privileged interactive `psql` session, set strong, unique passwords
with `\password moc_runtime` and `\password moc_auth_runtime`, then run
`ALTER ROLE moc_runtime LOGIN;` and `ALTER ROLE moc_auth_runtime LOGIN;`.
Use the respective roles in `SUPABASE_DATABASE_URL` and
`SUPABASE_AUTH_DATABASE_URL`. The runtime role explicitly switches into
an application, public-intake or worker role for each transaction. The auth
role manages only Better Auth tables. Use its role-level search_path with
Supavisor transaction pooling; do not rely on a session-local SET. Never give application processes the
project owner's password or put either connection string in a browser build.

Bucket provisioning adds only missing private buckets. It aborts the transaction
if a required name conflicts with an existing public or differently named
bucket. It does not change existing limits, MIME settings or policies. Review
the reported limits and confirm no object policy allows direct anonymous
access to MoC content before enabling S3 on the API. Use the published
[Supabase Storage creation guidance](https://supabase.com/docs/guides/storage/buckets/creating-buckets).

Schema installation does **not** copy existing users, domain records, storage
objects or scheduled work. The console is not production-ready until those
are reconciled against the authoritative source. Follow the
[cutover checklist](../docs/supabase-cutover.md); keep the old system and
backups intact until verification and rollback planning are complete.

## Existing-project cutover rehearsal

`node supabase/in-place-cutover.mjs --rehearse` emits a transaction that
rehearses a schema switch within the existing project, inserting from the
legacy tables directly in PostgreSQL without exporting user data. It checks
the table scope, verifies old-column parity, retains request priority and
legacy credentials, and keeps legacy Supabase Auth triggers isolated from the
new application tables. It always rolls back. Use a disposable fixture that
matches the production catalog; do not use it as a live production command.
The locks would interrupt a running app.

Before the actual same-project cutover, verify the runtime and auth SQL
connections, add and test production S3 credentials, reconcile existing
object links and bucket policies, and make sure only the intended scheduler
can run. Carry out production activation separately; this rehearsal does not
change any bucket or deploy an application.
