import { useDraggable, useDroppable } from "@dnd-kit/core";
import { useCallback, type MouseEvent, type TouchEvent } from "react";

// Keep the resting row in the layout while DragOverlay follows the gesture.
// Let clicks and text selection reach the controls inside the row.
export function useChecklistRowDrag(id: string, targetId = id) {
  const { listeners, setNodeRef: setDragRef, isDragging } = useDraggable({ id });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: targetId });
  const ref = useCallback((node: HTMLDivElement | null): void => {
    setDragRef(node);
    setDropRef(node);
  }, [setDragRef, setDropRef]);

  function start(event: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>): void {
    const target = event.target;
    if (!(target instanceof Element) || !event.currentTarget.contains(target)) return;
    if (target.closest('label, input, textarea, [contenteditable], [data-checklist-action]')) return;
    if (event.type === "touchstart") listeners?.onTouchStart(event);
    else listeners?.onMouseDown(event);
  }

  return { ref, isDragging, isOver, bindings: { "data-checklist-row": id, onMouseDown: start, onTouchStart: start } };
}
