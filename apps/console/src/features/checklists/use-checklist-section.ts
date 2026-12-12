import { useState } from "react";
import type { ChecklistSection } from "@moc/types/checklists";

export function useChecklistSection(section: ChecklistSection, activeId: string | null) {
  const [renaming, setRenaming] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const checkedCount = section.items.filter(item => item.checked).length;
  const activeIndex = section.items.findIndex(item => `item:${item.id}` === activeId);
  function startRename(): void { setRenaming(true); }
  function finishRename(): void { setRenaming(false); }
  function requestDelete(): void { setDeleteOpen(true); }
  return {
    state: { renaming, deleteOpen },
    actions: { startRename, finishRename, requestDelete, setDeleteOpen },
    meta: { checkedCount, activeIndex },
  };
}
