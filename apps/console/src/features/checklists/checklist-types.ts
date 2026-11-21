import type { Checklist } from "@moc/types/checklists";

export type ChecklistAddRequest = { type: "item"; target: "top" | string } | { type: "section" } | null;
export type ChecklistUpdate = (current: Checklist) => Checklist;
