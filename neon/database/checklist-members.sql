-- Per-run roster. Item assignments mirror into this table atomically.
CREATE TABLE IF NOT EXISTS public.checklist_members (
  checklist_id uuid NOT NULL REFERENCES public.checklists(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL,
  PRIMARY KEY (checklist_id,user_id),
  CONSTRAINT checklist_members_workspace_user_fkey FOREIGN KEY (workspace_id,user_id) REFERENCES public.workspace_users(workspace_id,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS checklist_members_user_id_idx ON public.checklist_members(user_id);
ALTER TABLE public.checklist_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS checklist_members_select ON public.checklist_members;
DROP POLICY IF EXISTS checklist_members_insert ON public.checklist_members;
DROP POLICY IF EXISTS checklist_members_delete ON public.checklist_members;
CREATE POLICY checklist_members_select ON public.checklist_members FOR SELECT TO moc_app USING (
 moc_private.is_workspace_member(workspace_id) AND moc_private.current_user_can(workspace_id,'can_read'));
CREATE POLICY checklist_members_insert ON public.checklist_members FOR INSERT TO moc_app WITH CHECK (
 moc_private.is_workspace_member(workspace_id) AND moc_private.current_user_can(workspace_id,'can_create') AND
 EXISTS (SELECT 1 FROM public.checklists c WHERE c.id=checklist_id AND c.workspace_id=checklist_members.workspace_id));
CREATE POLICY checklist_members_delete ON public.checklist_members FOR DELETE TO moc_app USING (
 moc_private.is_workspace_member(workspace_id) AND moc_private.current_user_can(workspace_id,'can_delete'));
GRANT SELECT,INSERT,DELETE ON public.checklist_members TO moc_app;
GRANT ALL ON public.checklist_members TO moc_worker;

CREATE OR REPLACE FUNCTION moc_private.checklist_member_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actual_workspace uuid;
BEGIN
 SELECT c.workspace_id INTO actual_workspace FROM public.checklists c WHERE c.id=NEW.checklist_id;
 IF actual_workspace IS NULL OR actual_workspace IS DISTINCT FROM NEW.workspace_id THEN
  RAISE EXCEPTION 'Checklist member must belong to the checklist workspace' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION moc_private.checklist_member_scope() FROM PUBLIC,moc_app,moc_public,moc_worker;
DROP TRIGGER IF EXISTS checklist_member_scope ON public.checklist_members;
CREATE TRIGGER checklist_member_scope BEFORE INSERT OR UPDATE ON public.checklist_members
 FOR EACH ROW EXECUTE FUNCTION moc_private.checklist_member_scope();

-- Backfill current valid assignments before installing activity capture.
INSERT INTO public.checklist_members(checklist_id,workspace_id,user_id)
SELECT DISTINCT i.checklist_id,c.workspace_id,a.user_id FROM public.checklist_item_assignees a
JOIN public.checklist_items i ON i.id=a.checklist_item_id
JOIN public.checklists c ON c.id=i.checklist_id
JOIN public.workspace_users m ON m.workspace_id=c.workspace_id AND m.user_id=a.user_id
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION moc_private.add_checklist_assignee_to_roster() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE run_id uuid; workspace uuid;
BEGIN
 SELECT i.checklist_id,c.workspace_id INTO run_id,workspace FROM public.checklist_items i
 JOIN public.checklists c ON c.id=i.checklist_id WHERE i.id=NEW.checklist_item_id;
 IF run_id IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(run_id::text,781234));
  INSERT INTO public.checklist_members(checklist_id,workspace_id,user_id) VALUES(run_id,workspace,NEW.user_id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION moc_private.add_checklist_assignee_to_roster() FROM PUBLIC,moc_app,moc_public,moc_worker;
DROP TRIGGER IF EXISTS checklist_assignee_adds_roster_member ON public.checklist_item_assignees;
CREATE TRIGGER checklist_assignee_adds_roster_member AFTER INSERT ON public.checklist_item_assignees
 FOR EACH ROW EXECUTE FUNCTION moc_private.add_checklist_assignee_to_roster();

CREATE OR REPLACE FUNCTION moc_private.record_checklist_member_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE run_id uuid; workspace uuid; person uuid; user_label text;
BEGIN
 run_id := CASE WHEN TG_OP='DELETE' THEN OLD.checklist_id ELSE NEW.checklist_id END;
 workspace := CASE WHEN TG_OP='DELETE' THEN OLD.workspace_id ELSE NEW.workspace_id END;
 person := CASE WHEN TG_OP='DELETE' THEN OLD.user_id ELSE NEW.user_id END;
 SELECT nullif(btrim(concat_ws(' ',u.name,u.surname)),'') INTO user_label FROM public.users u WHERE u.id=person;
 PERFORM moc_private.append_item_activity(workspace,'checklist',run_id,CASE TG_OP WHEN 'INSERT' THEN 'member_added' ELSE 'member_removed' END,'[]',
   jsonb_build_object('user_id',person,'label',user_label));
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE ALL ON FUNCTION moc_private.record_checklist_member_activity() FROM PUBLIC,moc_app,moc_public,moc_worker;
DROP TRIGGER IF EXISTS record_checklist_member_activity ON public.checklist_members;
CREATE TRIGGER record_checklist_member_activity AFTER INSERT OR DELETE ON public.checklist_members
 FOR EACH ROW EXECUTE FUNCTION moc_private.record_checklist_member_activity();
