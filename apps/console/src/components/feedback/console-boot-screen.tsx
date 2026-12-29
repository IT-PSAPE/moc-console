import { BrandMark } from '@moc/ui/components/display/brand-mark'
import { BootScreen } from '@moc/ui/components/feedback/boot-screen'

/** Shared frame for the session, app shell and workspace waits. */
export function ConsoleBootScreen() {
  return <BootScreen label="Loading MOC Console"><BrandMark className="size-12 rounded-xl" /></BootScreen>
}
