import { BootScreen } from "@moc/ui/components/feedback/boot-screen"
import { Spinner } from "@moc/ui/components/feedback/spinner"

export function BroadcastBootScreen() {
  return <BootScreen label="Loading broadcast"><Spinner size="lg" role="presentation" aria-hidden="true" /></BootScreen>
}
