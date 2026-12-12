import { Button } from "@moc/ui/components/controls/button";
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import { ArrowCounterClockwise, CaretDown } from "@moc/ui/icons";
import type { ChecklistUpdate } from "./checklist-types";
import { useChecklistReset } from "./use-checklist-reset";

export function ChecklistReset({ checked, onUpdate }: { checked: number; onUpdate: (change: ChecklistUpdate) => void }) {
  const { state, actions, dialog } = useChecklistReset(checked, onUpdate);
  if (!state.canEdit && !state.canDelete) return null;
  return (
    <>
      <Dropdown placement="bottom-end">
        <Dropdown.Trigger>
          <Button variant="ghost" size="sm" aria-label="Reset checklist" icon={<ArrowCounterClockwise />} disabled={!state.canUncheck && !state.canClear}>
            Reset <CaretDown className="size-3" />
          </Button>
        </Dropdown.Trigger>
        <Dropdown.Panel>
          {state.canEdit && <Dropdown.Item onSelect={actions.requestProgress} disabled={!state.canUncheck}>Uncheck all items</Dropdown.Item>}
          {state.canDelete && <Dropdown.Item onSelect={actions.requestAssignments} disabled={!state.canClear}>Clear item assignments</Dropdown.Item>}
        </Dropdown.Panel>
      </Dropdown>
      <ConfirmationDialog {...dialog} />
    </>
  );
}
