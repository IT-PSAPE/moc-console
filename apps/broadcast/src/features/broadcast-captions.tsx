import { Button } from "@moc/ui/components/controls/button"
import { ClosedCaptioning } from "@phosphor-icons/react"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"

export function BroadcastCaptions() {
  const { state, actions, meta } = useBroadcastPlaybackContext()
  const { setCaptionsButton, toggleCaptions } = actions
  if (!state.activeItem?.captions) return null

  return (
    <Button.Icon
      ref={setCaptionsButton}
      aria-label="Captions"
      aria-describedby={state.captionFeedback ? meta.captionFeedbackId : undefined}
      aria-pressed={state.captionsEnabled}
      title="Captions"
      variant="ghost"
      className="size-11 min-w-0 rounded-full border-transparent aria-pressed:bg-secondary aria-pressed:text-primary [&_svg]:size-5"
      icon={<ClosedCaptioning weight={state.captionsEnabled ? "fill" : "regular"} />}
      onClick={toggleCaptions}
    />
  )
}
