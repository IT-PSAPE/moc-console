import type { ReactNode } from "react"
import { cn } from "@moc/utils/cn"
import { Label } from "@moc/ui/components/display/text"

type MemberColumnProps = { label: string; className: string; children: ReactNode }

/** A directory column whose label appears on phones, where the column headers are hidden. */
export function MemberColumn({ label, className, children }: MemberColumnProps) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Label.xs aria-hidden="true" className="hidden text-quaternary landscape:block">{label}</Label.xs>
      {children}
    </div>
  )
}
