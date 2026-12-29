import { Button } from "@moc/ui/components/controls/button"
import { Spinner } from "@moc/ui/components/feedback/spinner"
import { Pause, Play, SkipBack, SkipForward } from '@moc/ui/icons'
import type { ReactNode } from "react"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"
import { BroadcastSkipButton } from "./broadcast-skip-button"
import { SHORTCUT_SEEK_SECONDS } from "./broadcast-shortcuts"

const stepButtonClassName = "size-11 min-w-0 rounded-full border-transparent [&_svg]:size-6"

type BroadcastTransportProps = { secondaryAction?: ReactNode; trailingAction?: ReactNode }

export function BroadcastTransport({ secondaryAction, trailingAction }: BroadcastTransportProps) {
  const { state, actions } = useBroadcastPlaybackContext()
  const { isBuffering, isPlaying, isSeekable } = state
  const { moveToNext, moveToPrevious, togglePlayback } = actions
  const playIcon = isPlaying ? <Pause weight="fill" className="animate-pop-in" /> : <Play weight="fill" className="animate-pop-in" />

  return (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center">
      {secondaryAction}
      <div className="col-start-2 flex items-center justify-center gap-3 portrait:gap-1 group-[:fullscreen]/video:short:gap-1">
        {isSeekable ? <BroadcastSkipButton seconds={-SHORTCUT_SEEK_SECONDS} /> : null}
        <Button.Icon
          aria-label="Previous item"
          variant="ghost"
          className={stepButtonClassName}
          icon={<SkipBack />}
          onClick={moveToPrevious}
        />
        <Button.Icon
          aria-busy={isBuffering || undefined}
          aria-label={isPlaying ? "Pause" : "Play"}
          variant="primary"
          className="size-14 min-w-0 rounded-full [&_svg]:size-7"
          icon={isBuffering ? <Spinner size="md" role="presentation" aria-hidden="true" className="size-7! text-inherit" /> : playIcon}
          onClick={togglePlayback}
        />
        <Button.Icon
          aria-label="Next item"
          variant="ghost"
          className={stepButtonClassName}
          icon={<SkipForward />}
          onClick={moveToNext}
        />
        {isSeekable ? <BroadcastSkipButton seconds={SHORTCUT_SEEK_SECONDS} /> : null}
      </div>
      {trailingAction}
    </div>
  )
}
