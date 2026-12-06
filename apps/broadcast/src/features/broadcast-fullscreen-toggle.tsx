import { Button } from "@moc/ui/components/controls/button"
import { ArrowsOut as Expand, ArrowsIn as Collapse } from '@moc/ui/icons'
import type { MouseEvent } from "react"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"

/** Renders nothing where the Fullscreen API is unavailable. */
export function BroadcastFullscreenToggle() {
  const { state, actions } = useBroadcastPlaybackContext()
  const { canFullscreen, isFullscreen } = state

  function handleToggleFullscreen(event: MouseEvent<HTMLButtonElement>): void {
    void actions.toggleFullscreen(event.currentTarget)
  }

  if (!canFullscreen) return null

  return (
    <Button.Icon
      aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      variant="ghost"
      className="col-start-3 size-11 min-w-0 shrink-0 rounded-full border-transparent text-quaternary hover:text-primary [&_svg]:size-4"
      icon={isFullscreen ? <Collapse /> : <Expand />}
      onClick={handleToggleFullscreen}
    />
  )
}
