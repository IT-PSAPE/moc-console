import { createContext, useContext, type ReactNode } from "react";
import type { ResolvedAssignee } from "@/data/fetch-assignees";
import { Alert } from "@moc/ui/components/feedback/alert";
import { Button } from "@moc/ui/components/controls/button";
import { useChecklistAssignees } from "./use-checklist-assignees";

type ChecklistAssigneesContextValue = {
  state: { assigneesMap: Map<string, ResolvedAssignee[]>; error: string | null; isFetching: boolean; isLoading: boolean };
  actions: { add: (itemId: string, userId: string) => Promise<void>; remove: (itemId: string, userId: string) => Promise<void>; retry: () => void };
};

const ChecklistAssigneesContext = createContext<ChecklistAssigneesContextValue | null>(null);

export function useChecklistAssigneesContext() {
  const context = useContext(ChecklistAssigneesContext);
  if (!context) throw new Error("Checklist assignee components must be used within ChecklistAssignees.Root");
  return context;
}

export function ChecklistAssigneesProvider({ checklistId, children }: { checklistId: string; children: ReactNode }) {
  const assignees = useChecklistAssignees(checklistId);
  const { state, actions } = assignees;

  return (
    <ChecklistAssigneesContext value={{ state, actions }}>
      <div aria-busy={state.isLoading || undefined} className="flex flex-col gap-3">
        {state.isLoading && <span className="sr-only" role="status">Loading checklist assignees</span>}
        {state.error && <Alert title="Couldn't load checklist assignees" description={state.error} variant="error" action={
          <Button variant="secondary" size="sm" onClick={actions.retry} disabled={state.isFetching} aria-busy={state.isFetching || undefined}>
            {state.isFetching ? "Retrying…" : "Retry"}
          </Button>
        } />}
        {children}
      </div>
    </ChecklistAssigneesContext>
  );
}
