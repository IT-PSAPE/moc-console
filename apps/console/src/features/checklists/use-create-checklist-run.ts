import { useCallback, useMemo, useState, type ChangeEvent } from "react";
import type { Checklist } from "@moc/types/checklists";
import { useCreateSubmission } from "@/hooks/use-create-submission";
import { useWorkspace } from "@/lib/workspace-context";

export type ChecklistRunSubmit =
  | { id: string; kind: "template"; template: Checklist; name: string; description: string }
  | { id: string; kind: "blank"; name: string; description: string };

type UseCreateChecklistRunOptions = {
  initialName?: string;
  open: boolean;
  template: Checklist | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ChecklistRunSubmit, isCurrent: () => boolean) => Promise<void> | void;
};

export function useCreateChecklistRun({ open, template, onOpenChange, onSubmit, initialName }: UseCreateChecklistRunOptions) {
  const { currentWorkspaceId } = useWorkspace();
  const templateId = template?.id;
  const draftScope = useMemo(() => ({ workspaceId: currentWorkspaceId, templateId, initialName, open }), [currentWorkspaceId, initialName, open, templateId]);
  const initialRunName = initialName ?? (template ? `${template.name} Run` : "");
  const initialDescription = template?.description ?? "";
  const [draft, setDraft] = useState({ scope: draftScope, name: initialRunName, description: initialDescription });
  const name = draft.scope === draftScope ? draft.name : initialRunName;
  const description = draft.scope === draftScope ? draft.description : initialDescription;
  const reset = useCallback(() => { setDraft({ scope: draftScope, name: open ? initialRunName : "", description: open ? initialDescription : "" }); }, [draftScope, initialDescription, initialRunName, open]);
  const submission = useCreateSubmission({
    open, canSubmit: name.trim().length > 0, create, reset, onOpenChange,
    scope: `checklist-run:${currentWorkspaceId ?? ""}:${templateId ?? "blank"}:${initialName ?? ""}`,
    successTitle: "Checklist run created",
    errorTitle: "Failed to create checklist run",
    errorMessage: "The checklist run could not be created. Your details are kept here so you can retry.",
  });

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    setDraft(current => ({ scope: draftScope, name: value, description: current.scope === draftScope ? current.description : initialDescription }));
  }

  function changeDescription(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    setDraft(current => ({ scope: draftScope, name: current.scope === draftScope ? current.name : name, description: value }));
  }

  async function create(id: string, isCurrent: () => boolean): Promise<void> {
    const shared = { id, name: name.trim(), description: description.trim() };
    await onSubmit(template ? { kind: "template", template, ...shared } : { kind: "blank", ...shared }, isCurrent);
  }

  const nameError = submission.state.attempted && !name.trim() ? "Enter a name." : undefined;

  return {
    state: { description, name, nameError, ...submission.state },
    actions: { changeDescription, changeName, ...submission.actions },
    meta: { title: template ? `New run from “${template.name}”` : "New blank checklist run" },
  };
}
