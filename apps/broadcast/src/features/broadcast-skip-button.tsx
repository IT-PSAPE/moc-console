import { Button } from "@moc/ui/components/controls/button"
import { ClockClockwise, ClockCounterClockwise } from "@moc/ui/icons"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"

type BroadcastSkipButtonProps = { seconds: number }

/** Jumps playback by `seconds`: negative goes back, positive goes forward. */
export function BroadcastSkipButton({ seconds }: BroadcastSkipButtonProps) {
  const { actions } = useBroadcastPlaybackContext()
  const distance = Math.abs(seconds)
  const Clock = seconds < 0 ? ClockCounterClockwise : ClockClockwise

  function handleSkip(): void {
    actions.seekBy(seconds)
  }

  return (
    <Button.Icon
      aria-label={`${seconds < 0 ? "Back" : "Forward"} ${distance} seconds`}
      variant="ghost"
      className="size-10 min-w-0 rounded-full border-transparent text-tertiary hover:text-primary"
      icon={(
        <span className="relative inline-flex">
          <Clock className="size-6" />
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-xs font-semibold leading-none">{distance}</span>
        </span>
      )}
      onClick={handleSkip}
    />
  )
}
