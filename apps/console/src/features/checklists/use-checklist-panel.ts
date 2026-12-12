import { useNavigate } from "react-router-dom";
import type { Checklist } from "@moc/types/checklists";
import { useChecklistEditor } from "./use-checklist-editor";

export function useChecklistPanel(checklist: Checklist, onClose: () => void) {
  const navigate = useNavigate();
  const editor = useChecklistEditor(checklist, onClose);

  function openFullPage(): void {
    onClose();
    navigate(`/checklists/${checklist.id}`);
  }

  return { ...editor, actions: { ...editor.actions, close: onClose, openFullPage } };
}
