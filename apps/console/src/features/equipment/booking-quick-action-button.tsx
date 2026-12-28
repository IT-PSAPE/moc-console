import type { ComponentProps } from "react";
import { Button } from "@moc/ui/components/controls/button";
import { TooltipLabel } from "@moc/ui/components/overlays/tooltip-label";

type BookingQuickActionButtonProps = {
  label: string;
  pendingLabel: string;
  isPending: boolean;
  /** Why the action is unavailable. Shown as a tooltip on the focusable, disabled button. */
  reason: string | null;
  disabled: boolean;
  size?: "sm" | "md";
  variant?: ComponentProps<typeof Button>["variant"];
  /** Names the record when several of these buttons share a page, such as list rows. */
  "aria-label"?: string;
  onRun: () => void;
};

export function BookingQuickActionButton({ label, pendingLabel, isPending, reason, disabled, size = "sm", variant, "aria-label": ariaLabel, onRun }: BookingQuickActionButtonProps) {
  if (reason) {
    return (
      <TooltipLabel label={reason}>
        <Button size={size} variant={variant} aria-label={ariaLabel} disabled focusableWhenDisabled>{label}</Button>
      </TooltipLabel>
    );
  }

  return <Button size={size} variant={variant} aria-label={ariaLabel} aria-busy={isPending} title={isPending ? pendingLabel : undefined} onClick={onRun} disabled={disabled || isPending}>{label}</Button>;
}
