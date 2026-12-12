import { Checkbox } from "@moc/ui/components/form/checkbox";
import { Paragraph } from "@moc/ui/components/display/text";
import type { ChecklistItem } from "@moc/types/checklists";
import { cn } from "@moc/utils/cn";

export function CheckRowGhost({ item }: { item: ChecklistItem }) {
  return (
    <div className="flex min-h-control rotate-1 scale-[1.02] items-center gap-2 rounded-lg border border-primary bg-primary px-3 py-2.5 opacity-90 shadow-lg">
      <span aria-hidden="true"><Checkbox checked={item.checked} disabled className="items-center" /></span>
      <Paragraph.sm className={cn(item.checked && "text-tertiary line-through")}>{item.label}</Paragraph.sm>
    </div>
  );
}
