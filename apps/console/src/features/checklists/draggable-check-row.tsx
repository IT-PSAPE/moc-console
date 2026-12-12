import type { ComponentType } from "react";
import { Trash } from "@moc/ui/icons";
import { Button } from "@moc/ui/components/controls/button";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { InlineEditableText } from "@moc/ui/components/form/inline-editable-text";
import type { ChecklistItem } from "@moc/types/checklists";
import { cn } from "@moc/utils/cn";
import { useChecklistPermissions } from "./use-checklist-permissions";
import { useChecklistRowDrag } from "./use-checklist-row-drag";

type DraggableCheckRowProps = {
  item: ChecklistItem;
  onToggle: (id: string) => void;
  onRename: (id: string, label: string) => void;
  onDelete: (id: string) => void;
  itemSlot?: ComponentType<{ item: ChecklistItem }>;
};

export function DraggableCheckRow({ item, onToggle, onRename, onDelete, itemSlot: ItemSlot }: DraggableCheckRowProps) {
  const { ref, bindings, isDragging } = useChecklistRowDrag(`item:${item.id}`);
  const { canDelete } = useChecklistPermissions();
  function toggle(): void { onToggle(item.id); }
  function rename(label: string): void { onRename(item.id, label); }
  function remove(): void { onDelete(item.id); }

  return (
    <div ref={ref} {...bindings} className={cn("group/item flex min-h-control w-full cursor-grab items-center gap-2 rounded-sm hover:bg-secondary", isDragging && "opacity-30")}>
      <Checkbox className="items-center" aria-label={item.checked ? `Mark ${item.label} incomplete` : `Mark ${item.label} complete`} checked={item.checked} onChange={toggle} />
      <InlineEditableText value={item.label} onSave={rename} ariaLabel={`Checklist item label: ${item.label}`} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" wrap className={cn("paragraph-sm min-w-0 flex-1 cursor-grab focus:cursor-text", item.checked && "text-tertiary line-through")} />
      <div data-checklist-action className="flex shrink-0 items-center gap-1">
        {ItemSlot && <ItemSlot item={item} />}
        {canDelete && <Button.Icon aria-label={`Delete ${item.label}`} variant="ghost" size="sm" icon={<Trash />} className="text-tertiary [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 group-hover/item:pointer-events-auto group-hover/item:opacity-100 group-focus-within/item:pointer-events-auto group-focus-within/item:opacity-100" onClick={remove} />}
      </div>
    </div>
  );
}
