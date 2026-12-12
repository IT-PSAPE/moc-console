import { useCallback, useState, type KeyboardEvent } from "react";
import { MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/core";
import type { Checklist, ChecklistItem, ChecklistSection } from "@moc/types/checklists";
import { randomId } from "@moc/utils/random-id";
import { useUndoNotification } from "@/hooks/use-undo-notification";
import { findItem, findItemPosition, removeItemFrom, restoreItemAt, updateChecklistItem } from "./checklist-helpers";
import { adjacentChecklistTarget, moveChecklistContent } from "./checklist-movement";
import type { ChecklistAddRequest, ChecklistUpdate } from "./checklist-types";

export function useChecklistContent(checklist: Checklist, onUpdate: (update: ChecklistUpdate) => void, addRequest: ChecklistAddRequest, onAddRequestDismiss?: () => void) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 7 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 8 } }),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [localAdd, setLocalAdd] = useState<ChecklistAddRequest>(null);
  const [expandedSections, setExpandedSections] = useState<string[]>(() => checklist.sections.map(section => section.id));
  const currentAdd = addRequest ?? localAdd;
  const notifyUndo = useUndoNotification();

  const dismissAdd = useCallback(() => {
    setLocalAdd(null);
    onAddRequestDismiss?.();
  }, [onAddRequestDismiss]);

  function toggle(itemId: string) {
    onUpdate(current => updateChecklistItem(current, itemId, item => ({ ...item, checked: !item.checked })));
  }

  function addTopItem(label: string) {
    const item: ChecklistItem = { id: randomId(), label, checked: false };
    onUpdate(current => ({ ...current, items: [...current.items, item] }));
  }

  function addSectionItem(sectionId: string, label: string) {
    const item: ChecklistItem = { id: randomId(), label, checked: false };
    onUpdate(current => ({ ...current, sections: current.sections.map(section => section.id === sectionId ? { ...section, items: [...section.items, item] } : section) }));
  }

  function addSection(name: string) {
    const section: ChecklistSection = { id: randomId(), name, items: [] };
    setExpandedSections(current => [...current, section.id]);
    onUpdate(current => ({ ...current, sections: [...current.sections, section] }));
  }

  function renameItem(itemId: string, label: string) {
    onUpdate(current => updateChecklistItem(current, itemId, item => ({ ...item, label })));
  }

  function deleteItem(itemId: string) {
    const item = findItem(checklist, itemId);
    const position = findItemPosition(checklist, itemId);
    onUpdate(current => removeItemFrom(current, itemId));
    if (!item || !position) return;
    notifyUndo("Item deleted", () => onUpdate(current => restoreItemAt(current, position.containerId, item, position.index)));
  }
  function renameSection(sectionId: string, name: string) { onUpdate(current => ({ ...current, sections: current.sections.map(section => section.id === sectionId ? { ...section, name } : section) })); }
  function deleteSection(sectionId: string) {
    onUpdate(current => {
      const section = current.sections.find(entry => entry.id === sectionId);
      return section ? { ...current, items: [...current.items, ...section.items], sections: current.sections.filter(entry => entry.id !== sectionId) } : current;
    });
  }
  function expandSection(sectionId: string): void {
    setExpandedSections(current => current.includes(sectionId) ? current : [...current, sectionId]);
  }

  function requestAddInSection(sectionId: string): void {
    expandSection(sectionId);
    setLocalAdd({ type: "item", target: sectionId });
  }

  function moveByKeyboard(event: KeyboardEvent<HTMLDivElement>): void {
    if (!event.altKey || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches("button[aria-keyshortcuts]")) return;
    const id = target.closest<HTMLElement>("[data-checklist-row]")?.dataset.checklistRow;
    if (!id) return;
    event.preventDefault();
    event.stopPropagation();
    const over = adjacentChecklistTarget(checklist, id, event.key === "ArrowDown" ? 1 : -1);
    if (!over) return;
    const destination = over.startsWith("item:") ? findItemPosition(checklist, over.slice(5))?.containerId
      : over.startsWith("container:") ? over.slice(10) : null;
    if (destination && destination !== "top") expandSection(destination);
    onUpdate(current => moveChecklistContent(current, id, over));
    const list = event.currentTarget;
    requestAnimationFrame(() => {
      const rows = list.querySelectorAll<HTMLElement>("[data-checklist-row]");
      const moved = Array.from(rows).find(row => row.dataset.checklistRow === id);
      moved?.querySelector<HTMLElement>("button[aria-keyshortcuts]")?.focus();
    });
  }

  const startDrag = useCallback((event: DragStartEvent) => setActiveId(String(event.active.id)), []);
  const dragOver = useCallback((event: DragOverEvent) => setOverId(event.over ? String(event.over.id) : null), []);
  const cancelDrag = useCallback(() => { setActiveId(null); setOverId(null); }, []);

  const endDrag = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    setOverId(null);
    if (!over || active.id === over.id) return;
    const activeIdValue = String(active.id);
    const overIdValue = String(over.id);

    onUpdate(current => moveChecklistContent(current, activeIdValue, overIdValue));
  }, [onUpdate]);

  const activeItem = activeId?.startsWith("item:") ? findItem(checklist, activeId.replace("item:", "")) : null;
  const activeSection = activeId?.startsWith("section:") ? checklist.sections.find((section) => section.id === activeId.replace("section:", "")) ?? null : null;
  const topActiveIndex = activeId?.startsWith("item:") ? checklist.items.findIndex((item) => `item:${item.id}` === activeId) : -1;

  return {
    state: { activeId, currentAdd, expandedSections, overId },
    actions: { addSection, addSectionItem, addTopItem, cancelDrag, deleteItem, deleteSection, dismissAdd, dragOver, endDrag, renameItem, renameSection, moveByKeyboard, requestAddInSection, setExpandedSections, startDrag, toggle },
    meta: { activeItem, activeSection, hasSections: checklist.sections.length > 0, sensors, topActiveIndex },
  };
}
