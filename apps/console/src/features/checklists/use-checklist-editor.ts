import { useCallback, useState } from "react";
import type { Checklist } from "@moc/types/checklists";
import { getChecklistCounts } from "./checklist-helpers";
import type { ChecklistAddRequest, ChecklistUpdate } from "./checklist-types";
import { useChecklists } from "./checklists-provider";
import { useChecklistActivitySession } from "./use-checklist-activity-session";
import { useChecklistDelete } from "./use-checklist-delete";
import { useChecklistPermissions } from "./use-checklist-permissions";
import { useCreateChecklistTemplate } from "./use-create-checklist-template";

export function useChecklistEditor(checklist: Checklist | null, onDeleted: (checklist: Checklist) => void) {
  const { actions: { updateChecklist } } = useChecklists();
  const [addRequest, setAddRequest] = useState<ChecklistAddRequest>(null);
  const deletion = useChecklistDelete(checklist, onDeleted);
  const counts = checklist ? getChecklistCounts(checklist) : { total: 0, checked: 0 };
  const permissions = useChecklistPermissions();
  const templateCreation = useCreateChecklistTemplate(checklist);
  const id = checklist?.id;
  const activitySessionId = useChecklistActivitySession(id);

  const update = useCallback((change: ChecklistUpdate): void => {
    if (id && permissions.canEdit) void updateChecklist(id, change, activitySessionId);
  }, [activitySessionId, id, permissions.canEdit, updateChecklist]);

  function updateName(name: string): void { update(current => ({ ...current, name })); }
  function updateDescription(description: string): void { update(current => ({ ...current, description })); }
  function addItem(): void { setAddRequest({ type: "item", target: "top" }); }
  function addSection(): void { setAddRequest({ type: "section" }); }
  function dismissAdd(): void { setAddRequest(null); }

  return {
    deleteDialog: deletion.dialog,
    state: { addRequest, ...templateCreation.state },
    actions: { ...templateCreation.actions, addItem, addSection, dismissAdd, openDelete: deletion.openDelete, update, updateName, updateDescription },
    meta: { counts, ...permissions, activitySessionId },
  };
}
