import { BrandMark } from '@moc/ui/components/display/brand-mark'

/** Shared frame for the session, app shell and workspace waits. */
export function BootScreen() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-primary">
      <BrandMark className="size-12 rounded-xl" />
      <span role="status" className="sr-only">Loading MOC Console</span>
    </main>
  )
}
