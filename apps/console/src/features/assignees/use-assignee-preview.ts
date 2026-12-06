import { useId, useRef, useState, type FocusEvent } from "react";
import type { PopoverChangeEventDetails } from "@moc/ui/components/overlays/popover";
import { formatAssigneeCount } from "./format-assignee-count";

export function useAssigneePreview(count: number) {
  const triggerId = useId();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const returnFocus = useRef(false);
  const restoringFocus = useRef(false);

  function changeOpen(next: boolean, event: PopoverChangeEventDetails): void {
    const panel = document.getElementById(panelId);
    // A hovered preview can close without moving keyboard focus to its trigger.
    returnFocus.current = !next && event.reason === "escape-key" && Boolean(panel?.contains(document.activeElement));
    setOpen(next);
  }

  function restoreTriggerFocus(): HTMLElement | false {
    if (!returnFocus.current) return false;
    returnFocus.current = false;
    const trigger = document.getElementById(triggerId);
    restoringFocus.current = Boolean(trigger);
    return trigger ?? false;
  }

  function openOnFocus(event: FocusEvent<HTMLElement>): void {
    if (!restoringFocus.current && event.currentTarget.matches(":focus-visible")) setOpen(true);
    restoringFocus.current = false;
  }

  return {
    state: { open },
    actions: { changeOpen, openOnFocus, restoreTriggerFocus },
    meta: { triggerId, panelId, label: formatAssigneeCount(count) },
  };
}
