import type { Checklist } from "@moc/types/checklists";
import { randomId } from "./random-id.js";

type ChecklistCopyTarget = Pick<Checklist, "id" | "kind" | "name" | "description"> & {
  scheduledAt?: string;
  requestId?: string;
};

export function copyChecklist(source: Checklist, target: ChecklistCopyTarget): Checklist {
  const now = new Date().toISOString();
  return {
    ...target,
    items: source.items.map(item => ({ id: randomId(), label: item.label, checked: false })),
    sections: source.sections.map(section => ({
      id: randomId(),
      name: section.name,
      items: section.items.map(item => ({ id: randomId(), label: item.label, checked: false })),
    })),
    createdAt: now,
    updatedAt: now,
  };
}
