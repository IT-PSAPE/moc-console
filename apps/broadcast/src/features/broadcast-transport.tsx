import { Button } from "@moc/ui/components/controls/button"
import { ArrowsOut as Expand, ArrowsIn as Collapse, Pause, Play, SkipBack, SkipForward } from '@phosphor-icons/react'
import type { MouseEvent, ReactNode } from "react"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"

const stepButtonClassName = "size-11 min-w-0 rounded-full border-transparent [&_svg]:size-6"

export function BroadcastTransport({ secondaryAction }: { secondaryAction?: ReactNode }) {
  const { state, actions } = useBroadcastPlaybackContext()
  const { isFullscreen, isPlaying } = state
  const { moveToNext, moveToPrevious, togglePlayback } = actions

  function handleToggleFullscreen(event: MouseEvent<HTMLButtonElement>): void {
    void actions.toggleFullscreen(event.currentTarget)
  }

  return (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center">
      {secondaryAction}
      <div className="col-start-2 flex items-center justify-center gap-3 group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:gap-1">
        <Button.Icon
          aria-label="Previous item"
          variant="ghost"
          className={stepButtonClassName}
          icon={<SkipBack />}
          onClick={moveToPrevious}
        />
        <Button.Icon
          aria-label={isPlaying ? "Pause" : "Play"}
          variant="ghost"
          className="size-14 min-w-0 rounded-full border-transparent [&_svg]:size-8"
          icon={isPlaying ? <Pause /> : <Play />}
          onClick={togglePlayback}
        />
        <Button.Icon
          aria-label="Next item"
          variant="ghost"
          className={stepButtonClassName}
          icon={<SkipForward />}
          onClick={moveToNext}
        />
      </div>
      <Button.Icon
        aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        variant="ghost"
        className="size-11 min-w-0 shrink-0 rounded-full border-transparent text-quaternary hover:text-primary [&_svg]:size-4"
        icon={isFullscreen ? <Collapse /> : <Expand />}
        onClick={handleToggleFullscreen}
      />
    </div>
  )
}
