import type { Checklist, ChecklistItem, ChecklistSection } from "@moc/types/checklists";

function structure(checklist: Checklist): string {
  return JSON.stringify([checklist.items.map(item => item.id), checklist.sections.map(section => [section.id, section.items.map(item => item.id)])]);
}

function items(checklist: Checklist): Map<string, ChecklistItem> {
  return new Map([...checklist.items, ...checklist.sections.flatMap(section => section.items)].map(item => [item.id, item]));
}

/** Reapply one captured user intent without copying unchanged sibling fields. */
export function rebaseChecklistChanges(before: Checklist, desired: Checklist, latest: Checklist): { checklist: Checklist; conflict: boolean } {
  const changedStructure = structure(before) !== structure(desired);
  let conflict = changedStructure && structure(latest) !== structure(before) && structure(latest) !== structure(desired);
  function merge<T extends object>(original: T, intent: T, current: T, fields: readonly (keyof T)[]): T {
    const result = { ...current };
    for (const field of fields) {
      if (original[field] === intent[field]) continue;
      if (current[field] !== original[field] && current[field] !== intent[field]) conflict = true;
      result[field] = intent[field];
    }
    return result;
  }
  const originalItems = items(before);
  const desiredItems = items(desired);
  const latestItems = items(latest);
  const originalSections = new Map(before.sections.map(section => [section.id, section]));
  const desiredSections = new Map(desired.sections.map(section => [section.id, section]));
  const latestSections = new Map(latest.sections.map(section => [section.id, section]));
  for (const [id, original] of originalItems) {
    const current = latestItems.get(id);
    if (!desiredItems.has(id) && current && (current.label !== original.label || current.checked !== original.checked)) conflict = true;
  }
  for (const [id, original] of originalSections) {
    const current = latestSections.get(id);
    if (!desiredSections.has(id) && current && current.name !== original.name) conflict = true;
  }
  for (const [id, item] of desiredItems) {
    const original = originalItems.get(id);
    if (original && !latestItems.has(id) && (original.label !== item.label || original.checked !== item.checked)) conflict = true;
  }
  for (const [id, section] of desiredSections) {
    const original = originalSections.get(id);
    if (original && !latestSections.has(id) && original.name !== section.name) conflict = true;
  }
  function mergeItem(item: ChecklistItem): ChecklistItem {
    const original = originalItems.get(item.id);
    const intent = desiredItems.get(item.id);
    const current = latestItems.get(item.id) ?? item;
    return original && intent ? merge(original, intent, current, ["label", "checked"]) : current;
  }
  function mergeSection(section: ChecklistSection): ChecklistSection {
    const original = originalSections.get(section.id);
    const intent = desiredSections.get(section.id);
    const current = latestSections.get(section.id) ?? section;
    const result = original && intent ? merge(original, intent, current, ["name"]) : current;
    return { ...result, items: section.items.map(mergeItem) };
  }
  const shape = changedStructure ? desired : latest;
  const checklist = { ...merge(before, desired, latest, ["name", "description", "scheduledAt"]), items: shape.items.map(mergeItem), sections: shape.sections.map(mergeSection) };
  return { checklist: conflict ? { ...desired, createdAt: latest.createdAt, updatedAt: latest.updatedAt } : checklist, conflict };
}
