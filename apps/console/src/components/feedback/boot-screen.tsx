import { BrandMark } from '@moc/ui/components/display/brand-mark'
import { DelayedVisibility } from '@moc/ui/components/feedback/delayed-visibility'
import { Spinner } from '@moc/ui/components/feedback/spinner'

/** Full-screen wait while the session or workspace loads. Fast loads show nothing; slow ones show the brand and the Gather loader. */
export function BootScreen() {
  return (
    <main aria-label="Loading MOC Console" className="flex min-h-dvh items-center justify-center bg-primary">
      <DelayedVisibility>
        <div className="flex flex-col items-center gap-6">
          <BrandMark className="size-12 rounded-xl" />
          <Spinner size="lg" />
        </div>
      </DelayedVisibility>
    </main>
  )
}
