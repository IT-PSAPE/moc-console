import { useCopyFeedback } from "@/hooks/use-copy-feedback"
import { Button } from "@moc/ui/components/controls/button"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { Check, Copy } from "@moc/ui/icons"
import { cn } from "@moc/utils/cn"
import type { ReactNode } from "react"

type CopyMetaRowProps = {
  icon: ReactNode
  label: string
  value: string
  copyLabel: string
  valueClassName?: string
  /** More actions for the value, after Copy. */
  children?: ReactNode
}

/** A detail row whose value people paste somewhere else: a link, a key, a passcode. */
export function CopyMetaRow({ icon, label, value, copyLabel, valueClassName, children }: CopyMetaRowProps) {
  const { state, actions } = useCopyFeedback<"value">()
  function copyValue(): void { void actions.copy(value, "value") }

  return (
    <MetaRow icon={icon} label={label}>
      {/* The buttons are taller than the text line, so they reach into the row's padding. */}
      <div className="-my-2 flex min-w-0 max-w-full flex-1 items-center gap-1 landscape:-my-3">
        <Paragraph.sm className={cn("min-w-0 flex-1 truncate", valueClassName)}>{value}</Paragraph.sm>
        <Button.Icon aria-label={copyLabel} variant="ghost" size="sm" icon={state.copiedField ? <Check className="text-success" /> : <Copy />} onClick={copyValue} />
        {children}
      </div>
    </MetaRow>
  )
}
