-- Opt-in only, after staging acceptance and after the old scheduler is stopped.
-- Set Vault secrets moc_api_origin (HTTPS origin) and moc_api_cron_secret first.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
DO $$
BEGIN
  IF (SELECT count(*) FROM vault.decrypted_secrets WHERE name = 'moc_api_origin') <> 1
    OR (SELECT count(*) FROM vault.decrypted_secrets WHERE name = 'moc_api_cron_secret') <> 1
    OR NOT EXISTS (SELECT FROM vault.decrypted_secrets
      WHERE name = 'moc_api_origin' AND decrypted_secret ~ '^https://[a-z0-9.-]+$')
    OR NOT EXISTS (SELECT FROM vault.decrypted_secrets
      WHERE name = 'moc_api_cron_secret' AND length(decrypted_secret) >= 32) THEN
    RAISE EXCEPTION 'Configure the MoC scheduler Vault secrets before scheduling jobs';
  END IF;
END;
$$;
SELECT cron.schedule(
  'moc-api-' || jobs.job,
  jobs.schedule,
  format($command$
    SELECT net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'moc_api_origin') || %L,
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'moc_api_cron_secret')
      ),
      timeout_milliseconds := 55000
    );
  $command$, '/api/cron/' || jobs.job)
)
FROM (VALUES
  ('scheduled', '* * * * *'),
  ('push', '* * * * *'),
  ('uploads', '* * * * *'),
  ('notifications', '0 1 * * *'),
  ('archive', '0 0 * * 1'),
  ('streams', '0 9 * * *')
) AS jobs(job, schedule);
COMMIT;
