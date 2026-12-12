import { CaretDown as NavArrowDown } from '@moc/ui/icons';
import { Input } from "@moc/ui/components/form/input";
import { useInlineChecklistInput } from "./use-inline-checklist-input";

export function InlineSectionInput({ onSubmit, onDismiss, initialValue }: { initialValue?: string; onSubmit: (value: string) => void; onDismiss: () => void }) {
  const { state, actions, inputRef } = useInlineChecklistInput(onSubmit, onDismiss, false, initialValue);
  return (
    <div className="flex items-center gap-2 py-1">
      <NavArrowDown className="size-4 shrink-0 text-tertiary" />
      <Input aria-label="Checklist section name" name="checklist-section-name" ref={inputRef} style="ghost" className="-ml-1 flex-1 rounded-sm px-1" placeholder="Section name…" value={state.value} onChange={actions.handleChange} onKeyDown={actions.handleKeyDown} onBlur={actions.handleBlur} />
    </div>
  );
}
