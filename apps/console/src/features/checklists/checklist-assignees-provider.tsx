import { createContext, useContext, type ReactNode } from "react";
import { useChecklists } from "./checklists-provider";
import { useChecklistAssignees } from "./use-checklist-assignees";

type ChecklistAssigneesContextValue = ReturnType<typeof useChecklistAssignees>;

const ChecklistAssigneesContext = createContext<ChecklistAssigneesContextValue | null>(null);

export function useChecklistAssigneesContext() {
  const context = useContext(ChecklistAssigneesContext);
  if (!context) throw new Error("Checklist assignee components must be used within ChecklistAssignees.Root");
  return context;
}

export function ChecklistAssigneesProvider({ checklistId, activitySessionId, children }: { checklistId: string; activitySessionId: string; children: ReactNode }) {
  const { actions: { finishChecklistUpdates } } = useChecklists();
  const assignees = useChecklistAssignees(checklistId, activitySessionId, finishChecklistUpdates);
  return <ChecklistAssigneesContext value={assignees}>{children}</ChecklistAssigneesContext>;
}
