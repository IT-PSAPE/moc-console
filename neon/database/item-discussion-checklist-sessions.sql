-- Additive, idempotent rollout for activity session aggregation. This can be
-- applied to an existing discussion schema without replaying legacy imports.
ALTER TABLE public.item_activity ADD COLUMN IF NOT EXISTS activity_session_id uuid;
\ir item-discussion-recording.sql
\ir item-discussion-children.sql
