import { Paragraph, Title } from "@moc/ui/components/display/text"
import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Notification } from "@moc/ui/components/feedback/notification"
import { cn } from "@moc/utils/cn"
import { ListBullets, WifiSlash } from "@moc/ui/icons"
import type { ReactNode } from "react"
import { useBroadcastItemDisplay, useBroadcastPlaybackContext } from "./broadcast-playback-provider"
import { BroadcastScrubber } from "./broadcast-scrubber"
import { BroadcastTransport } from "./broadcast-transport"
import { BroadcastVolume } from "./broadcast-volume"
import { getPlaybackStatus, PLAYBACK_STATUS_LABELS } from "./playback-status"

type BroadcastNowPlayingProps = { secondaryAction?: ReactNode; trailingAction?: ReactNode }

export function BroadcastNowPlaying({ secondaryAction, trailingAction }: BroadcastNowPlayingProps) {
  const { actions, meta, state } = useBroadcastPlaybackContext()
  const { activeItem, captionFeedback, hasStarted, isBuffering, isFullscreenQueueOpen, isOnline, isPlaying, playbackError } = state
  const isRetryingCaptions = captionFeedback === "retrying"
  const display = useBroadcastItemDisplay(activeItem?.id)
  const statusLabel = PLAYBACK_STATUS_LABELS[getPlaybackStatus({ hasStarted, isBuffering, isPlaying })]

  return (
    <section className={cn(
      "flex w-full flex-col gap-4",
      "group-[:fullscreen]/video:mx-auto group-[:fullscreen]/video:grid group-[:fullscreen]/video:max-w-184 group-[:fullscreen]/video:shrink-0 group-[:fullscreen]/video:grid-cols-[minmax(14rem,2fr)_minmax(0,1fr)] group-[:fullscreen]/video:gap-x-6 group-[:fullscreen]/video:gap-y-1 group-[:fullscreen]/video:portrait:grid-cols-1",
      "group-[:fullscreen]/video:pt-2 group-[:fullscreen]/video:pr-[max(1rem,env(safe-area-inset-right))] group-[:fullscreen]/video:pb-[max(0.5rem,env(safe-area-inset-bottom))] group-[:fullscreen]/video:pl-[max(1rem,env(safe-area-inset-left))]",
      // Reserve 15rem for the compact transport row, plus padding and the right safe area.
      "group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:flex group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:w-[calc(15.75rem+max(0.75rem,env(safe-area-inset-right)))] group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:justify-center-safe group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:gap-2 group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:pr-[max(0.75rem,env(safe-area-inset-right))] group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:pl-3",
    )} aria-label="Player controls">
      {playbackError ? (
        <div className="col-span-full"><Notification title="Playback needs attention" description={playbackError} variant="warning" /></div>
      ) : null}
      {isOnline ? null : (
        <Alert className="col-span-full items-center py-1.5" icon={<WifiSlash className="size-4" />} title="Offline" variant="warning" />
      )}
      <div className="sr-only" role="status" aria-live="polite">{isBuffering ? "Buffering" : ""}</div>
      <div className="col-span-full flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <Paragraph.xs className="text-quaternary group-[:fullscreen]/video:hidden">{statusLabel}</Paragraph.xs>
          <Title.h1 className="title-h6 [overflow-wrap:anywhere] group-[:fullscreen]/video:truncate" aria-live="polite">{display?.title ?? statusLabel}</Title.h1>
          {display?.artist ? <Paragraph.sm className="mt-0.5 [overflow-wrap:anywhere] text-tertiary group-[:fullscreen]/video:truncate">{display.artist}</Paragraph.sm> : null}
        </div>
        <Button
          aria-controls={meta.queueId}
          aria-expanded={isFullscreenQueueOpen}
          className="hidden group-[:fullscreen]/video:inline-flex"
          icon={<ListBullets />}
          onClick={actions.toggleFullscreenQueue}
          variant="ghost"
        >
          Playlist
        </Button>
      </div>

      <BroadcastScrubber />
      <BroadcastTransport secondaryAction={secondaryAction} trailingAction={trailingAction} />
      <BroadcastVolume />
      {captionFeedback ? (
        <Alert
          id={meta.captionFeedbackId}
          title={isRetryingCaptions ? "Loading captions…" : "Captions couldn’t load"}
          variant="warning"
          className="col-span-full items-center gap-x-2 py-1.5 [&>div]:min-w-0"
          action={(
            <Button variant="secondary" size="sm" disabled={isRetryingCaptions} onClick={actions.retryCaptions}>
              Retry captions
            </Button>
          )}
        />
      ) : null}
    </section>
  )
}
