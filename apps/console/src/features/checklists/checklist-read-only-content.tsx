import type { Checklist, ChecklistItem } from "@moc/types/checklists";
import type { ComponentType } from "react";
import { CheckCircle, Circle } from "@phosphor-icons/react";
import { Label, Paragraph } from "@moc/ui/components/display/text";
import { DividedList } from "@moc/ui/components/display/divided-list";
import { ListItemCard } from "@moc/ui/components/display/list-item-card";

type ChecklistReadOnlyContentProps = {
  checklist: Checklist;
  itemSlot?: ComponentType<{ item: ChecklistItem }>;
};

export function ChecklistReadOnlyContent({ checklist, itemSlot: ItemSlot }: ChecklistReadOnlyContentProps) {
  function renderItem(item: ChecklistItem) {
    return (
      <ListItemCard.Root key={item.id} className="px-0">
        <ListItemCard.Leading>{item.checked ? <CheckCircle aria-label="Complete" /> : <Circle aria-label="Incomplete" />}</ListItemCard.Leading>
        <ListItemCard.Content>
          <Paragraph.sm className="whitespace-normal break-words [overflow-wrap:anywhere]">{item.label}</Paragraph.sm>
          <Paragraph.xs className="text-tertiary">{item.checked ? "Complete" : "Incomplete"}</Paragraph.xs>
        </ListItemCard.Content>
        {ItemSlot && <ListItemCard.Trailing><ItemSlot item={item} /></ListItemCard.Trailing>}
      </ListItemCard.Root>
    );
  }

  function renderSection(section: Checklist["sections"][number]) {
    return <section key={section.id} className="min-w-0">
      <Label.sm className="block pb-2 whitespace-normal break-words [overflow-wrap:anywhere]">{section.name}</Label.sm>
      <DividedList>{section.items.map(renderItem)}</DividedList>
    </section>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {checklist.items.length > 0 && <DividedList>{checklist.items.map(renderItem)}</DividedList>}
      {checklist.sections.map(renderSection)}
    </div>
  );
}
