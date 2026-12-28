import { Button } from "@moc/ui/components/controls/button"
import { ArrowClockwise, ArrowCounterClockwise } from "@moc/ui/icons"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"

type BroadcastSkipButtonProps = { seconds: number }

/** Jumps playback by `seconds`: negative goes back, positive goes forward. */
export function BroadcastSkipButton({ seconds }: BroadcastSkipButtonProps) {
  const { actions } = useBroadcastPlaybackContext()
  const distance = Math.abs(seconds)
  const Arrow = seconds < 0 ? ArrowCounterClockwise : ArrowClockwise

  function handleSkip(): void {
    actions.seekBy(seconds)
  }

  return (
    <Button.Icon
      aria-label={`${seconds < 0 ? "Back" : "Forward"} ${distance} seconds`}
      variant="ghost"
      className="size-11 min-w-0 rounded-full border-transparent text-tertiary hover:text-primary"
      icon={(
        <span className="relative size-7!">
          <Arrow className="size-full" />
          <span aria-hidden="true" className="absolute inset-x-0 top-0.5 bottom-0 flex items-center justify-center text-[0.5625rem] font-bold leading-none tabular-nums">{distance}</span>
        </span>
      )}
      onClick={handleSkip}
    />
  )
}
