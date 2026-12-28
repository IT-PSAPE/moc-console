import { Paragraph } from "./text"
import { cn } from "@moc/utils/cn"
import type { HTMLAttributes, ReactNode } from "react"

// Two-column label/value row for detail pages: a fluid, capped label column
// (icon + caption) on the left, the value — plain text or a `style="ghost"`
// control — filling the remainder.
export function MetaRow({ icon, label, children, 'aria-busy': ariaBusy }: Pick<HTMLAttributes<HTMLDivElement>, 'aria-busy'> & { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div aria-busy={ariaBusy} className="grid grid-cols-[minmax(0,min(9rem,36%))_minmax(0,1fr)] items-start gap-4 min-h-control">
      <div className="flex min-h-control min-w-0 items-start gap-2 py-2 landscape:min-h-control-lg landscape:py-3 text-tertiary">
        <span className="flex h-5 shrink-0 items-center *:size-4">{icon}</span>
        <Paragraph.xs className="min-w-0 break-words leading-5 text-tertiary">{label}</Paragraph.xs>
      </div>
      <div data-ui-property-value className={cn(
        "flex min-h-control min-w-0 flex-col items-start justify-center py-2 [overflow-wrap:anywhere] paragraph-sm text-primary landscape:min-h-control-lg landscape:py-3",
        "[&>:not([data-ui-property-control])]:min-w-0 [&>:not([data-ui-property-control])]:max-w-full",
        "[&>[data-ui-property-control]]:-my-2 [&>:has([data-ui-property-control])]:-my-2 landscape:[&>[data-ui-property-control]]:-my-3 landscape:[&>:has([data-ui-property-control])]:-my-3",
        "[&_[data-ui-property-control]]:-ml-[var(--ui-property-control-inset)] [&_[data-ui-property-control]]:w-[calc(100%+var(--ui-property-control-inset))]",
        "[&>[data-ui-property-control=choice]]:max-w-[calc(16rem+var(--ui-property-control-inset))] landscape:[&>[data-ui-property-control=choice]]:max-w-none",
      )}>{children}</div>
    </div>
  )
}
