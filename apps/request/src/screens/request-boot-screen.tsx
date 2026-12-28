import { BrandMark } from '@moc/ui/components/display/brand-mark'
import { BootScreen } from '@moc/ui/components/feedback/boot-screen'

export function RequestBootScreen() {
  return <BootScreen label="Loading PE Church"><BrandMark className="size-12 rounded-xl" /></BootScreen>
}
