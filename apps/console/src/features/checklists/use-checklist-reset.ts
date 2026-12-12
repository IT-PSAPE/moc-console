import { useState } from "react";
import type { Checklist, ChecklistItem, ChecklistSection } from "@moc/types/checklists";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { useChecklistAssigneesContext } from "./checklist-assignees-provider";
import type { ChecklistUpdate } from "./checklist-types";
import { useChecklistPermissions } from "./use-checklist-permissions";

type ResetTarget = "run" | "progress" | "assignments";

const prompts = {
  run: {
    title: "Reset checklist?",
    description: "Clear all checkmarks and item assignments. Keep the items, sections and checklist members.",
    confirmLabel: "Reset checklist",
  },
  progress: {
    title: "Uncheck all items?",
    description: "Keep the items, sections, members and assignments. Only the checkmarks will be cleared.",
    confirmLabel: "Uncheck all items",
  },
  assignments: {
    title: "Clear item assignments?",
    description: "Remove everyone from their items. Checklist members and checkmarks will stay in place.",
    confirmLabel: "Clear item assignments",
  },
};

function resetProgress(checklist: Checklist): Checklist {
  function uncheck(item: ChecklistItem): ChecklistItem { return item.checked ? { ...item, checked: false } : item; }
  function resetSection(section: ChecklistSection): ChecklistSection { return { ...section, items: section.items.map(uncheck) }; }
  return { ...checklist, items: checklist.items.map(uncheck), sections: checklist.sections.map(resetSection) };
}

export function useChecklistReset(checked: number, onUpdate: (change: ChecklistUpdate) => void) {
  const { state, actions } = useChecklistAssigneesContext();
  const { canEdit, canDelete } = useChecklistPermissions();
  const [target, setTarget] = useState<ResetTarget | null>(null);
  const [error, setError] = useState<string>();
  const canUncheck = canEdit && checked > 0;
  const canReset = state.canReset && (canUncheck || state.canClear);

  function select(next: ResetTarget | null): void {
    setError(undefined);
    setTarget(next);
  }

  function requestReset(): void { select("run"); }
  function requestProgress(): void { select("progress"); }
  function requestAssignments(): void { select("assignments"); }
  function changeOpen(open: boolean): void { if (!open) select(null); }

  async function confirm(): Promise<void> {
    setError(undefined);
    try {
      if (target === "progress" && canUncheck) onUpdate(resetProgress);
      if (target === "run" && canReset) await actions.resetRun();
      if (target === "assignments" && state.canClear) await actions.clearAssignments();
    } catch (failure) {
      setError(getErrorMessage(failure, "The checklist could not be reset. Try again."));
      return;
    }
    select(null);
  }

  return {
    state: { canEdit, canDelete, canUncheck, canClear: state.canClear, canReset },
    actions: { requestReset, requestProgress, requestAssignments },
    dialog: {
      ...prompts[target ?? "progress"], open: target !== null, onConfirm: confirm, onOpenChange: changeOpen,
      isConfirming: state.isClearing, errorText: error,
      confirmDisabled: target === "run" ? !canReset : target === "progress" ? !canUncheck : !state.canClear,
    },
  };
}
