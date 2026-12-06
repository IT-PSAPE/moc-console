# MoC schema on Supabase PostgreSQL

The latest app keeps its Postgres contracts and Better Auth account UUIDs.
Supabase hosts the database; the app does not access it through PostgREST or
Supabase Auth. Private object bodies live in Supabase Storage. Do not apply the
old Supabase console schema or the Neon-specific bootstrap to this target.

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

The bootstrap applies version `202612060001` in one transaction, including the
request-links, discussion, bookings, scheduling, broadcast, storage metadata
and invitation migrations. It records the version after the schema is in place,
refuses an already-populated application database, and checks tables, functions,
grants and the Supabase API roles. A second apply is deliberately refused;
use `--verify` instead. For local verification only, set `PGHOST`, `PGPORT`,
`PGUSER`, `PGDATABASE`, and `PGSSLMODE=disable` for disposable PostgreSQL.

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
role manages only Better Auth tables. Never give application processes the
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
