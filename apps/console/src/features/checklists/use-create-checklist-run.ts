import { useCallback, useMemo, useState, type ChangeEvent } from "react";
import type { Checklist } from "@moc/types/checklists";
import { useCreateSubmission } from "@/hooks/use-create-submission";
import { useWorkspace } from "@/lib/workspace-context";

export type ChecklistRunSubmit =
  | { id: string; kind: "template"; template: Checklist; name: string; description: string }
  | { id: string; kind: "blank"; name: string; description: string };

export type ChecklistTemplateSelection = {
  templates: Checklist[];
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
};

const blankTemplateValue = "blank";

type UseCreateChecklistRunOptions = {
  initialName?: string;
  open: boolean;
  template: Checklist | null;
  templateSelection?: ChecklistTemplateSelection;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ChecklistRunSubmit, isCurrent: () => boolean) => Promise<void> | void;
};

export function useCreateChecklistRun({ open, template, templateSelection, onOpenChange, onSubmit, initialName }: UseCreateChecklistRunOptions) {
  const { currentWorkspaceId } = useWorkspace();
  const templateId = template?.id;
  const draftScope = useMemo(() => ({ workspaceId: currentWorkspaceId, templateId, initialName, open }), [currentWorkspaceId, initialName, open, templateId]);
  const [draft, setDraft] = useState<{ scope: typeof draftScope; name?: string; description?: string; chosenTemplate?: Checklist }>({ scope: draftScope });
  const currentDraft = draft.scope === draftScope ? draft : undefined;
  const selectedTemplate = template ?? currentDraft?.chosenTemplate;
  const name = currentDraft?.name ?? initialName ?? (selectedTemplate ? `${selectedTemplate.name} Run` : "");
  const description = currentDraft?.description ?? selectedTemplate?.description ?? "";
  const reset = useCallback(() => setDraft({ scope: draftScope }), [draftScope]);
  const submission = useCreateSubmission({
    open, canSubmit: name.trim().length > 0, create, reset, onOpenChange,
    scope: `checklist-run:${currentWorkspaceId ?? ""}:${templateId ?? "blank"}:${initialName ?? ""}`,
    successTitle: "Checklist run created",
    errorTitle: "Couldn't create checklist run",
    errorMessage: "The checklist run could not be created. Your details are kept here so you can retry.",
  });

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    setDraft({ ...currentDraft, scope: draftScope, name: event.target.value });
  }

  function changeDescription(event: ChangeEvent<HTMLInputElement>) {
    setDraft({ ...currentDraft, scope: draftScope, description: event.target.value });
  }

  function changeTemplate(id: string): void {
    const chosenTemplate = templateSelection?.templates.find(item => item.id === id);
    setDraft({ ...currentDraft, scope: draftScope, chosenTemplate });
  }

  async function create(id: string, isCurrent: () => boolean): Promise<void> {
    const shared = { id, name: name.trim(), description: description.trim() };
    await onSubmit(selectedTemplate ? { kind: "template", template: selectedTemplate, ...shared } : { kind: "blank", ...shared }, isCurrent);
  }

  const nameError = submission.state.attempted && !name.trim() ? "Enter a name." : undefined;

  return {
    state: { description, name, nameError, ...submission.state },
    actions: { changeDescription, changeName, changeTemplate, ...submission.actions },
    meta: {
      title: templateSelection ? "New linked checklist" : template ? `New run from “${template.name}”` : "New blank checklist run",
      templateValue: selectedTemplate?.id ?? blankTemplateValue,
      templateItems: [
        { value: blankTemplateValue, label: "Blank checklist" },
        ...(templateSelection?.templates.map(item => ({ value: item.id, label: item.name })) ?? []),
      ],
    },
  };
}
