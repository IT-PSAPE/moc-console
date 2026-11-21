import { Paragraph, Title } from "@moc/ui/components/display/text"
import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Notification } from "@moc/ui/components/feedback/notification"
import { cn } from "@moc/utils/cn"
import { ListBullets } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { useBroadcastItemDisplay, useBroadcastPlaybackContext } from "./broadcast-playback-provider"
import { BroadcastScrubber } from "./broadcast-scrubber"
import { BroadcastTransport } from "./broadcast-transport"
import { BroadcastVolume } from "./broadcast-volume"

export function BroadcastNowPlaying({ secondaryAction }: { secondaryAction?: ReactNode }) {
  const { actions, meta, state } = useBroadcastPlaybackContext()
  const { activeItem, captionFeedback, isFullscreenQueueOpen, playbackError } = state
  const isRetryingCaptions = captionFeedback === "retrying"
  const display = useBroadcastItemDisplay(activeItem?.id)

  return (
    <section className={cn(
      "flex w-full flex-col gap-4",
      "group-[:fullscreen]/video:mx-auto group-[:fullscreen]/video:grid group-[:fullscreen]/video:max-w-184 group-[:fullscreen]/video:shrink-0 group-[:fullscreen]/video:grid-cols-[minmax(14rem,2fr)_minmax(0,1fr)] group-[:fullscreen]/video:gap-x-6 group-[:fullscreen]/video:gap-y-1 group-[:fullscreen]/video:portrait:grid-cols-1",
      "group-[:fullscreen]/video:pt-2 group-[:fullscreen]/video:pr-[max(1rem,env(safe-area-inset-right))] group-[:fullscreen]/video:pb-[max(0.5rem,env(safe-area-inset-bottom))] group-[:fullscreen]/video:pl-[max(1rem,env(safe-area-inset-left))]",
      // Reserve 15rem for the compact transport row, plus padding and the right safe area.
      "group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:flex group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:w-[calc(15.75rem+max(0.75rem,env(safe-area-inset-right)))] group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:justify-center-safe group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:gap-2 group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:pr-[max(0.75rem,env(safe-area-inset-right))] group-[:fullscreen]/video:[@media_(orientation:landscape)_and_(width>=30rem)_and_(height<30rem)]:pl-3",
    )} aria-label="Now playing">
      {playbackError ? (
        <div className="col-span-full"><Notification title="Playback needs attention" description={playbackError} variant="warning" /></div>
      ) : null}
      <div className="col-span-full flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <Title.h1 className="title-h6 [overflow-wrap:anywhere] group-[:fullscreen]/video:truncate" aria-live="polite">{display?.title ?? "Now playing"}</Title.h1>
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
      <BroadcastTransport secondaryAction={secondaryAction} />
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
