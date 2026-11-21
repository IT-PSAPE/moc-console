import { BroadcastLayout } from "@/features/broadcast-layout"
import { Button } from "@moc/ui/components/controls/button"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { Radio as Antenna } from "@phosphor-icons/react"
import { Link } from "react-router-dom"
import { routes } from "./broadcast-routes"

export function BroadcastRouteFallback({ title, description }: { title: string; description: string }) {
  return (
    <BroadcastLayout>
      <EmptyState
        headingLevel="h1"
        icon={<Antenna />}
        title={title}
        description={description}
        action={<Button.Link variant="secondary" render={<Link to={routes.home} />}>Back to home</Button.Link>}
      />
    </BroadcastLayout>
  )
}
