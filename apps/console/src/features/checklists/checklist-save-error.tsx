import { Alert } from "@moc/ui/components/feedback/alert";
import { Button } from "@moc/ui/components/controls/button";
import { useChecklists } from "./checklists-provider";

export function ChecklistSaveError({ checklistId }: { checklistId: string }) {
  const { state: { checklistSaveErrors }, actions } = useChecklists();
  const failure = checklistSaveErrors[checklistId];

  function retry(): void { void actions.retryChecklist(checklistId); }
  function discard(): void { void actions.discardChecklistChanges(checklistId); }

  if (!failure) return null;

  return (
    <Alert
      title="Checklist changes couldn’t be saved"
      description={failure.error.message}
      variant="error"
      action={(
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={retry} disabled={failure.isSaving}>Retry changes</Button>
          <Button type="button" size="sm" variant="ghost" onClick={discard} disabled={failure.isSaving}>Discard and reload</Button>
        </div>
      )}
    />
  );
}
