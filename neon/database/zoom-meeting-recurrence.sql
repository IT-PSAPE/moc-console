-- Forward migration: retain provider recurrence termination and concrete occurrences.
-- NULL means not hydrated; [] is an authoritative empty occurrence collection.
ALTER TABLE public.zoom_meetings ADD COLUMN IF NOT EXISTS recurrence_rule jsonb;
ALTER TABLE public.zoom_meetings ADD COLUMN IF NOT EXISTS provider_occurrences jsonb;
COMMENT ON COLUMN public.zoom_meetings.recurrence_rule IS 'Whitelisted canonical Zoom recurrence policy, including finite end_date_time/end_times or explicit unlimited end_times=0.';
COMMENT ON COLUMN public.zoom_meetings.provider_occurrences IS 'Canonical Zoom occurrence identities, instants, duration and status; NULL means unknown, [] means no returned occurrences.';
ALTER TABLE public.zoom_meetings ADD COLUMN IF NOT EXISTS provider_details_verified boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.zoom_meetings.provider_details_verified IS 'True only after full provider detail hydration; false keeps a partial create reconcilable after reload.';
