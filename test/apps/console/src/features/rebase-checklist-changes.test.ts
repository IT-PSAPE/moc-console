import { expect, test } from "vitest";
import type { Checklist } from "@moc/types/checklists";
import { rebaseChecklistChanges } from "../../../../../apps/console/src/features/checklists/rebase-checklist-changes";
const before: Checklist = { id: "run", kind: "instance", name: "Service", description: "Notes", items: [{ id: "a", label: "Audio", checked: false }, { id: "b", label: "Batteries", checked: false }], sections: [], createdAt: "created", updatedAt: "v1" };

test("an item intent preserves another item's canonical rename and a newer description", () => {
  const desired = { ...before, items: before.items.map(item => item.id === "a" ? { ...item, checked: true } : item) };
  const latest = { ...before, description: "New notes", updatedAt: "v2", items: before.items.map(item => item.id === "b" ? { ...item, label: "New battery instructions" } : item) };
  expect(rebaseChecklistChanges(before, desired, latest)).toEqual({ conflict: false, checklist: { ...latest, items: [{ ...before.items[0], checked: true }, latest.items[1]] } });
});

test("concurrent structural edits remain an explicit conflict and retain the local draft", () => {
  const desired = { ...before, items: [...before.items, { id: "local", label: "Local task", checked: false }] };
  const latest = { ...before, updatedAt: "v2", items: [...before.items, { id: "remote", label: "Remote task", checked: false }] };
  expect(rebaseChecklistChanges(before, desired, latest)).toEqual({ conflict: true, checklist: { ...desired, updatedAt: "v2" } });
});

test("a removed remotely edited item cannot be silently recreated", () => {
  const desired = { ...before, items: before.items.map(item => item.id === "a" ? { ...item, label: "My local label" } : item) };
  const latest = { ...before, items: [before.items[1]], updatedAt: "v2" };
  expect(rebaseChecklistChanges(before, desired, latest)).toEqual({ conflict: true, checklist: { ...desired, updatedAt: "v2" } });
});

test("a local section rename retains a remotely added task", () => {
  const section = { id: "section", name: "Before", items: before.items };
  const original = { ...before, items: [], sections: [section] };
  const desired = { ...original, sections: [{ ...section, name: "My heading" }] };
  const latest = { ...original, sections: [{ ...section, items: [...section.items, { id: "remote", label: "New remote task", checked: false }] }] };
  expect(rebaseChecklistChanges(original, desired, latest)).toEqual({ conflict: false, checklist: { ...latest, sections: [{ ...latest.sections[0], name: "My heading" }] } });
});

test("a queued removal cannot discard a newer edit to that same item", () => {
  const desired = { ...before, items: [before.items[1]] };
  const latest = { ...before, updatedAt: "v2", items: [{ ...before.items[0], label: "New remote instructions" }, before.items[1]] };
  expect(rebaseChecklistChanges(before, desired, latest)).toEqual({ conflict: true, checklist: { ...desired, updatedAt: "v2" } });
});
