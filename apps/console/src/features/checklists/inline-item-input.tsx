import { Checkbox } from "@moc/ui/components/form/checkbox";
import { Input } from "@moc/ui/components/form/input";
import { useInlineChecklistInput } from "./use-inline-checklist-input";

export function InlineItemInput({ onSubmit, onDismiss }: { onSubmit: (value: string) => void; onDismiss: () => void }) {
  const { state, actions, inputRef } = useInlineChecklistInput(onSubmit, onDismiss, true);
  return (
    <div className="flex min-h-control items-center gap-2">
      <span aria-hidden="true"><Checkbox className="items-center" disabled /></span>
      <Input aria-label="Checklist item label" name="checklist-item-label" ref={inputRef} style="ghost" className="-ml-1 flex-1 rounded-sm px-1" placeholder="Item label…" value={state.value} onChange={actions.handleChange} onKeyDown={actions.handleKeyDown} onBlur={actions.handleBlur} />
    </div>
  );
}
