ALTER TABLE public.api_rate_limit_windows DROP CONSTRAINT IF EXISTS api_rate_limit_windows_policy_check;
ALTER TABLE public.api_rate_limit_windows ADD CONSTRAINT api_rate_limit_windows_policy_check CHECK (policy IN (
  'public_notification_wake',
  'signed_ingest',
  'oauth_mutation',
  'provider_proxy_read',
  'provider_proxy_write',
  'telegram_webhook',
  'telegram_mini_app',
  'authenticated_notification_mutation',
  'public_submission_lookup',
  'public_submission_mutation',
  'public_broadcast_read'
));
