import type { Checklist } from "@moc/types/checklists";
import { useExclusiveTask } from "@/hooks/use-exclusive-task";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { useChecklists } from "./checklists-provider";
import { useChecklistPermissions } from "./use-checklist-permissions";
import { getErrorMessage } from "@moc/utils/get-error-message";

export function useCreateChecklistTemplate(checklist: Checklist | null) {
  const { actions: { createChecklistTemplateFromRun } } = useChecklists();
  const { currentWorkspaceId } = useWorkspace();
  const { canCreate } = useChecklistPermissions();
  const { toast } = useFeedback();
  const operation = useExclusiveTask(`checklist-template:${currentWorkspaceId ?? ""}:${checklist?.id ?? ""}`);

  async function create(): Promise<void> {
    if (!canCreate || checklist?.kind !== "instance") return;
    await operation.actions.run(async signal => {
      try {
        await createChecklistTemplateFromRun(checklist);
        if (!signal.aborted) toast({ title: "Checklist template created", variant: "success" });
      } catch (error) {
        if (!signal.aborted) toast({ title: "Couldn't create checklist template", description: getErrorMessage(error, "The checklist template could not be created."), variant: "error" });
      }
    });
  }

  return { state: { isCreatingTemplate: operation.state.isPending }, actions: { createTemplate: create } };
}
