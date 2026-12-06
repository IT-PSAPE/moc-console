import type { ReactElement } from "react"
import { ArrowUpRight, LinkBreak as LinkSlash } from '../../icons'
import { Button } from "../controls/button"
import { Label } from "./text"

type LinkedRecordRowProps = {
  label: string
  detail?: string
  render: ReactElement
  onRemove?: () => void
  disabled?: boolean
}

/** Compact link chip for a single linked record — used inside a `MetaRow` value column. */
export function LinkedRecordRow({ label, detail, render, onRemove, disabled }: LinkedRecordRowProps) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <Button.Link render={render} variant="ghost" size="sm" icon={<ArrowUpRight />} iconPosition="trailing" data-ui-property-control="" className="h-auto min-h-control-sm min-w-0 flex-1 justify-start whitespace-normal py-2 landscape:h-auto landscape:min-h-control-lg landscape:py-3 [--ui-property-control-inset:10px] [&>span]:min-w-0 [&>span]:text-left [&>span]:[overflow-wrap:anywhere]">
        {detail ? <span className="flex min-w-0 flex-col gap-0.5">
          {label}
          <Label.xs className="text-tertiary">{detail}</Label.xs>
        </span> : label}
      </Button.Link>
      {onRemove && <Button.Icon icon={<LinkSlash />} aria-label={`Unlink ${label}`} variant="ghost" size="sm" onClick={onRemove} disabled={disabled} />}
    </div>
  )
}
