import type { ComponentType } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { DotsSix as Drag, Trash } from '@moc/ui/icons';
import { Button } from "@moc/ui/components/controls/button";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { InlineEditableText } from "@moc/ui/components/form/inline-editable-text";
import type { ChecklistItem } from "@moc/types/checklists";
import { cn } from "@moc/utils/cn";
import { useChecklistPermissions } from "./use-checklist-permissions";

type DraggableCheckRowProps = {
  item: ChecklistItem;
  onToggle: (id: string) => void;
  onRename: (id: string, label: string) => void;
  onDelete: (id: string) => void;
  itemSlot?: ComponentType<{ item: ChecklistItem }>;
};

export function DraggableCheckRow({ item, onToggle, onRename, onDelete, itemSlot: ItemSlot }: DraggableCheckRowProps) {
  const { attributes, listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({ id: `item:${item.id}` });
  const { setNodeRef: setDropRef } = useDroppable({ id: `item:${item.id}` });
  const style = { transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.3 : undefined };
  const { canDelete } = useChecklistPermissions();
  function toggle() { onToggle(item.id); }
  function rename(label: string) { onRename(item.id, label); }
  function remove() { onDelete(item.id); }

  return (
    <div ref={setDropRef}>
      <div ref={setDragRef} style={style} className="group/item relative flex min-h-control w-full items-center gap-2 transition-colors hover:bg-tertiary">
        <Button.Icon
          {...listeners}
          {...attributes}
          aria-label={`Reorder ${item.label}`}
          variant="ghost"
          size="sm"
          icon={<Drag />}
          className="cursor-grab touch-none text-quaternary opacity-0 transition-opacity focus-visible:opacity-100 group-hover/item:opacity-100 group-focus-within/item:opacity-100 [@media(hover:none)]:opacity-100 landscape:opacity-100"
        />
        <Checkbox className="items-center" aria-label={item.checked ? `Mark ${item.label} incomplete` : `Mark ${item.label} complete`} checked={item.checked} onChange={toggle} />
        <InlineEditableText value={item.label} onSave={rename} ariaLabel={`Checklist item label: ${item.label}`} wrap className={cn("paragraph-sm min-w-0 flex-1", item.checked && "text-tertiary line-through")} />
        {ItemSlot && <div className="shrink-0"><ItemSlot item={item} /></div>}
        {canDelete && <Button.Icon aria-label="Delete item" variant="ghost" size="sm" icon={<Trash />} className="shrink-0 text-quaternary opacity-0 transition-opacity focus-visible:opacity-100 group-hover/item:opacity-100 group-focus-within/item:opacity-100 [@media(hover:none)]:opacity-100 landscape:opacity-100" onClick={remove} />}
      </div>
    </div>
  );
}
