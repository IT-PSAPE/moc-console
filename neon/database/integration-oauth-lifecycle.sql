-- OAuth attempts and provider work share a durable epoch, including disconnects.
CREATE TABLE IF NOT EXISTS moc_private.integration_oauth_lifecycles (
  provider text NOT NULL CHECK (provider IN ('youtube', 'zoom')),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  generation uuid NOT NULL DEFAULT gen_random_uuid(),
  state_hash text,
  initiating_user_id uuid,
  initiating_session_id text,
  redirect_uri text,
  attempt_expires_at timestamptz,
  PRIMARY KEY (provider, workspace_id)
);
CREATE TABLE IF NOT EXISTS moc_private.integration_oauth_revocations (
  provider text PRIMARY KEY CHECK (provider IN ('youtube', 'zoom')),
  lease_id uuid,
  lease_until timestamptz
);
INSERT INTO moc_private.integration_oauth_revocations(provider) VALUES ('youtube'), ('zoom') ON CONFLICT DO NOTHING;
INSERT INTO moc_private.integration_oauth_lifecycles(provider, workspace_id)
 SELECT 'youtube', workspace_id FROM public.youtube_connections ON CONFLICT DO NOTHING;
INSERT INTO moc_private.integration_oauth_lifecycles(provider, workspace_id)
 SELECT 'zoom', workspace_id FROM public.zoom_connections ON CONFLICT DO NOTHING;
ALTER TABLE moc_private.integration_oauth_lifecycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE moc_private.integration_oauth_revocations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON moc_private.integration_oauth_lifecycles, moc_private.integration_oauth_revocations FROM PUBLIC, moc_app, moc_public;
GRANT SELECT, INSERT, UPDATE, DELETE ON moc_private.integration_oauth_lifecycles, moc_private.integration_oauth_revocations TO moc_worker;

CREATE OR REPLACE FUNCTION public.integration_connection_generation(p_provider text, p_workspace uuid) RETURNS uuid
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, moc_private AS $$
DECLARE v_generation uuid;
BEGIN
 IF p_provider NOT IN ('youtube','zoom') THEN RAISE EXCEPTION 'Unknown integration provider'; END IF;
 IF current_setting('role',true) = 'moc_app'
   AND NOT (moc_private.is_workspace_member(p_workspace) AND moc_private.current_user_can(p_workspace,'can_read'))
 THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 INSERT INTO moc_private.integration_oauth_lifecycles(provider,workspace_id) VALUES(p_provider,p_workspace) ON CONFLICT DO NOTHING;
 SELECT generation INTO v_generation FROM moc_private.integration_oauth_lifecycles WHERE provider=p_provider AND workspace_id=p_workspace;
 RETURN v_generation;
END $$;
CREATE OR REPLACE FUNCTION public.assert_integration_connection_generation(p_provider text, p_workspace uuid, p_generation uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, moc_private AS $$
DECLARE v_generation uuid;
BEGIN
 IF current_setting('role',true) = 'moc_app'
   AND NOT (moc_private.is_workspace_member(p_workspace) AND moc_private.current_user_can(p_workspace,'can_read'))
 THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 SELECT generation INTO v_generation FROM moc_private.integration_oauth_lifecycles
  WHERE provider=p_provider AND workspace_id=p_workspace FOR SHARE;
 IF p_generation IS NULL OR v_generation IS DISTINCT FROM p_generation THEN
  RAISE EXCEPTION 'Provider connection changed; refresh and try again' USING ERRCODE='40001';
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.integration_connection_generation(text,uuid), public.assert_integration_connection_generation(text,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.integration_connection_generation(text,uuid), public.assert_integration_connection_generation(text,uuid,uuid) TO moc_app,moc_worker;

-- Keep the existing provider retirement and credential transaction authoritative.
-- Channel-specific playlist defaults cannot follow a connection to another channel.
CREATE OR REPLACE FUNCTION moc_private.reset_replaced_youtube_playlist() RETURNS trigger
 LANGUAGE plpgsql SET search_path = pg_catalog,public AS $$
BEGIN
 IF OLD.channel_id IS DISTINCT FROM NEW.channel_id AND NEW.presets IS NOT NULL THEN
  NEW.presets := jsonb_set(NEW.presets, '{playlistId}', 'null'::jsonb);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS youtube_reset_replaced_playlist ON public.youtube_connections;
CREATE TRIGGER youtube_reset_replaced_playlist BEFORE UPDATE ON public.youtube_connections
 FOR EACH ROW EXECUTE FUNCTION moc_private.reset_replaced_youtube_playlist();

-- Entity deletion triggers retain cancellation receipts for any late send.
-- Deleting queue rows first would erase the information needed to clean it up.
CREATE OR REPLACE FUNCTION public.delete_integration_oauth_connection(p_provider text, p_workspace_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog,public,moc_private AS $$
BEGIN
 IF p_provider NOT IN ('youtube','zoom') THEN RAISE EXCEPTION 'Unknown integration provider'; END IF;
 IF p_provider='zoom' THEN
  PERFORM 1 FROM public.zoom_connections WHERE workspace_id=p_workspace_id FOR UPDATE;
  DELETE FROM public.zoom_meetings WHERE workspace_id=p_workspace_id;
 END IF;
 DELETE FROM moc_private.integration_oauth_tokens WHERE provider=p_provider AND workspace_id=p_workspace_id;
 IF p_provider='youtube' THEN DELETE FROM public.youtube_connections WHERE workspace_id=p_workspace_id;
 ELSE DELETE FROM public.zoom_connections WHERE workspace_id=p_workspace_id; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.delete_zoom_integrations_for_user(p_zoom_user_id text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog,public,moc_private AS $$
DECLARE target record;
BEGIN
 IF nullif(btrim(p_zoom_user_id),'') IS NULL THEN RAISE EXCEPTION 'A Zoom user identifier is required'; END IF;
 FOR target IN SELECT workspace_id FROM public.zoom_connections WHERE zoom_user_id=p_zoom_user_id ORDER BY workspace_id FOR UPDATE LOOP
  PERFORM public.delete_integration_oauth_connection('zoom',target.workspace_id);
 END LOOP;
END $$;

-- Replacement retirement uses the current entity-cancellation contract.
CREATE OR REPLACE FUNCTION public.save_integration_oauth_connection(p_provider text, p_workspace_id uuid, p_access_token text, p_refresh_token text, p_token_expires_at timestamp with time zone, p_connection jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'moc_private'
    AS $$
DECLARE
  v_connected_by uuid;
  v_channel_id text;
  v_channel_title text;
  v_zoom_user_id text;
  v_email text;
  v_display_name text;
  v_existing_zoom_user_id text;
  v_existing_channel_id text;
BEGIN
  IF p_provider NOT IN ('youtube', 'zoom')
    OR nullif(btrim(p_access_token), '') IS NULL
    OR nullif(btrim(p_refresh_token), '') IS NULL
    OR p_token_expires_at IS NULL
    OR jsonb_typeof(p_connection) <> 'object'
  THEN
    RAISE EXCEPTION 'Invalid integration OAuth connection payload' USING ERRCODE = 'check_violation';
  END IF;

  v_connected_by := nullif(btrim(p_connection ->> 'connected_by'), '')::uuid;
  IF v_connected_by IS NULL THEN
    RAISE EXCEPTION 'A connection owner is required' USING ERRCODE = 'not_null_violation';
  END IF;

  IF p_provider = 'youtube' THEN
    v_channel_id := nullif(btrim(p_connection ->> 'channel_id'), '');
    v_channel_title := nullif(btrim(p_connection ->> 'channel_title'), '');
    IF v_channel_id IS NULL OR v_channel_title IS NULL THEN
      RAISE EXCEPTION 'YouTube channel metadata is required' USING ERRCODE = 'not_null_violation';
    END IF;

    -- Preserve the existing YouTube write order.
    INSERT INTO moc_private.integration_oauth_tokens (
      provider, workspace_id, access_token, refresh_token, token_expires_at,
      refresh_lock_id, refresh_lock_expires_at
    ) VALUES (
      p_provider, p_workspace_id, p_access_token, p_refresh_token, p_token_expires_at,
      NULL, NULL
    )
    ON CONFLICT (provider, workspace_id) DO UPDATE
    SET access_token = EXCLUDED.access_token,
        refresh_token = EXCLUDED.refresh_token,
        token_expires_at = EXCLUDED.token_expires_at,
        refresh_lock_id = NULL,
        refresh_lock_expires_at = NULL,
        updated_at = now();

    -- Locked after the moc_private tokens, which is the order the YouTube disconnect
    -- path already uses.
    SELECT channel_id INTO v_existing_channel_id
    FROM public.youtube_connections
    WHERE workspace_id = p_workspace_id
    FOR UPDATE;

    IF v_existing_channel_id IS NOT NULL
      AND v_existing_channel_id IS DISTINCT FROM v_channel_id
    THEN
      -- The workspace has authorised a different channel, so its in-flight
      -- streams belong to a channel this connection can no longer read. Nothing
      -- can start, stop or reconcile them again, and the sync's deletion gate —
      -- "the moc_app channel is the channel we recorded" — would otherwise
      -- be comparing the new channel against itself and read every one of those
      -- rows as deleted on YouTube. That happens here, in the reconnect the user
      -- just performed, instead of unattended in the daily sweep.
      --
      -- Finished streams are kept: they are history, they are never looked up by
      -- the sync, and so they are never deletion candidates.
      -- Entity deletion owns cancellation and preserves in-flight delivery receipts.
      DELETE FROM public.streams
      WHERE workspace_id = p_workspace_id
        AND stream_status <> 'complete'
        AND actual_end_time IS NULL;
    END IF;

    INSERT INTO public.youtube_connections (
      workspace_id, channel_id, channel_title, token_expires_at, status, connected_by
    ) VALUES (
      p_workspace_id, v_channel_id, v_channel_title, p_token_expires_at, 'active', v_connected_by
    )
    ON CONFLICT (workspace_id) DO UPDATE
    SET channel_id = EXCLUDED.channel_id,
        channel_title = EXCLUDED.channel_title,
        token_expires_at = EXCLUDED.token_expires_at,
        status = 'active',
        connected_by = EXCLUDED.connected_by;
    RETURN;
  END IF;

  v_zoom_user_id := nullif(btrim(p_connection ->> 'zoom_user_id'), '');
  v_email := nullif(btrim(p_connection ->> 'email'), '');
  v_display_name := nullif(btrim(p_connection ->> 'display_name'), '');
  IF v_zoom_user_id IS NULL OR v_email IS NULL OR v_display_name IS NULL THEN
    RAISE EXCEPTION 'Zoom account metadata is required' USING ERRCODE = 'not_null_violation';
  END IF;

  SELECT zoom_user_id INTO v_existing_zoom_user_id
  FROM public.zoom_connections
  WHERE workspace_id = p_workspace_id
  FOR UPDATE;

  IF v_existing_zoom_user_id IS NOT NULL
    AND v_existing_zoom_user_id IS DISTINCT FROM v_zoom_user_id
  THEN
    DELETE FROM public.zoom_connections
    WHERE workspace_id = p_workspace_id;
  END IF;

  -- Zoom disconnect/deauthorization lock the public connection before moc_private
  -- tokens. Maintain that same order here to avoid a cross-table deadlock.
  INSERT INTO moc_private.integration_oauth_tokens (
    provider, workspace_id, access_token, refresh_token, token_expires_at,
    refresh_lock_id, refresh_lock_expires_at
  ) VALUES (
    p_provider, p_workspace_id, p_access_token, p_refresh_token, p_token_expires_at,
    NULL, NULL
  )
  ON CONFLICT (provider, workspace_id) DO UPDATE
  SET access_token = EXCLUDED.access_token,
      refresh_token = EXCLUDED.refresh_token,
      token_expires_at = EXCLUDED.token_expires_at,
      refresh_lock_id = NULL,
      refresh_lock_expires_at = NULL,
      updated_at = now();

  INSERT INTO public.zoom_connections (
    workspace_id, zoom_user_id, email, display_name, token_expires_at, status, connected_by
  ) VALUES (
    p_workspace_id, v_zoom_user_id, v_email, v_display_name, p_token_expires_at, 'active', v_connected_by
  )
  ON CONFLICT (workspace_id) DO UPDATE
  SET zoom_user_id = EXCLUDED.zoom_user_id,
      email = EXCLUDED.email,
      display_name = EXCLUDED.display_name,
      token_expires_at = EXCLUDED.token_expires_at,
      status = 'active',
      connected_by = EXCLUDED.connected_by;
END;
$$;
