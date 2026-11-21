import { useCallback, useState, type ChangeEvent } from "react";
import { useCreateSubmission } from "@/hooks/use-create-submission";
import { useWorkspace } from "@/lib/workspace-context";

type ChecklistDraft = { name: string; description: string };
const initialState: ChecklistDraft = { name: "", description: "" };

export function useCreateChecklistForm(open: boolean, onOpenChange: (open: boolean) => void, onCreate: (checklist: ChecklistDraft, attemptId?: string) => Promise<void>) {
  const [form, setForm] = useState(initialState);
  const { currentWorkspaceId } = useWorkspace();
  const canSubmit = form.name.trim().length > 0;
  const reset = useCallback(() => setForm(initialState), []);
  const submission = useCreateSubmission({ open, canSubmit, create, reset, onOpenChange, scope: `create-checklist-template:${currentWorkspaceId ?? ''}`, successTitle: 'Checklist template created', errorTitle: 'Failed to create checklist template', errorMessage: 'The checklist template could not be created.' });

  function create(attemptId: string): Promise<void> {
    return onCreate({ name: form.name.trim(), description: form.description.trim() }, attemptId);
  }

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    setForm((current) => ({ ...current, name: event.target.value }));
  }

  function changeDescription(event: ChangeEvent<HTMLInputElement>) {
    setForm((current) => ({ ...current, description: event.target.value }));
  }

  const nameError = submission.state.attempted && !canSubmit ? 'Enter a name.' : undefined;

  return { state: { form, nameError, ...submission.state }, actions: { changeDescription, changeName, ...submission.actions } };
}
