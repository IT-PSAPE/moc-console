import type { ReactNode } from "react"
import { Label } from "@moc/ui/components/display/text"
import { StreamProviderIcon } from "./stream-provider-icon"

type StreamProviderSectionProps = {
  provider: "youtube" | "zoom"
  title: string
  children: ReactNode
}

export function StreamProviderSection({ provider, title, children }: StreamProviderSectionProps) {
  return (
    <section aria-label={title} className="not-first:mt-6 not-first:border-t not-first:border-secondary not-first:pt-4">
      <Label.sm className="flex items-center gap-2 pb-2 text-primary">
        <StreamProviderIcon provider={provider} decorative />
        {title}
      </Label.sm>
      {children}
    </section>
  )
}
