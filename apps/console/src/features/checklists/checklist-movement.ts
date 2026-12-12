import type { Checklist } from "@moc/types/checklists";
import { findItem, findItemContainer, findItemPosition, insertItemAt, removeItemFrom, reorder } from "./checklist-helpers";

export function moveChecklistContent(checklist: Checklist, activeId: string, overId: string): Checklist {
  if (activeId.startsWith("section:") && overId.startsWith("section-target:")) {
    const from = checklist.sections.findIndex(section => section.id === activeId.slice(8));
    const to = checklist.sections.findIndex(section => section.id === overId.slice(15));
    return from < 0 || to < 0 ? checklist : { ...checklist, sections: reorder(checklist.sections, from, to) };
  }
  if (!activeId.startsWith("item:")) return checklist;

  const itemId = activeId.slice(5);
  const item = findItem(checklist, itemId);
  const source = findItemContainer(checklist, itemId);
  if (!item || !source) return checklist;

  const overItemId = overId.startsWith("item:") ? overId.slice(5) : null;
  const target = overItemId ? findItemContainer(checklist, overItemId)
    : overId.startsWith("container:") ? overId.slice(10)
      : overId.startsWith("section-target:") && checklist.sections.some(section => section.id === overId.slice(15)) ? overId.slice(15) : null;
  if (!target || (target !== "top" && !checklist.sections.some(section => section.id === target))) return checklist;
  if (source === target) {
    const sourceItems = source === "top" ? checklist.items : checklist.sections.find(section => section.id === source)?.items ?? [];
    const from = sourceItems.findIndex(value => value.id === itemId);
    const to = overItemId ? sourceItems.findIndex(value => value.id === overItemId) : sourceItems.length - 1;
    const items = reorder(sourceItems, from, to);
    return source === "top" ? { ...checklist, items }
      : { ...checklist, sections: checklist.sections.map(section => section.id === source ? { ...section, items } : section) };
  }

  const updated = removeItemFrom(checklist, itemId);
  const targetItems = target === "top" ? updated.items : updated.sections.find(section => section.id === target)?.items ?? [];
  const index = overItemId ? targetItems.findIndex(value => value.id === overItemId) : -1;
  return insertItemAt(updated, target, item, index < 0 ? targetItems.length : index);
}

// Keyboard movement follows the list order, including empty sections.
export function adjacentChecklistTarget(checklist: Checklist, activeId: string, step: -1 | 1): string | null {
  if (activeId.startsWith("section:")) {
    const index = checklist.sections.findIndex(section => section.id === activeId.slice(8));
    const target = checklist.sections[index + step];
    return index >= 0 && target ? `section-target:${target.id}` : null;
  }
  const position = findItemPosition(checklist, activeId.slice(5));
  if (!position) return null;
  const groups = [{ id: "top", items: checklist.items }, ...checklist.sections];
  const index = groups.findIndex(group => group.id === position.containerId);
  const sibling = groups[index].items[position.index + step];
  if (sibling) return `item:${sibling.id}`;
  const group = groups[index + step];
  if (!group) return null;
  return step === 1 && group.items.length ? `item:${group.items[0].id}` : `container:${group.id}`;
}
