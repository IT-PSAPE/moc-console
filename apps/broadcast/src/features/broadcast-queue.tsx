import type { BroadcastItem } from "@moc/types/broadcast/broadcast"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { cn } from "@moc/utils/cn"
import { useEffect } from "react"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"
import { BroadcastQueueItem } from "./broadcast-queue-item"
import { useScrollFade } from "./use-scroll-fade"

const FADE = "2rem"
const fadeStyles = {
  both: { maskImage: `linear-gradient(to bottom, transparent, black ${FADE}, black calc(100% - ${FADE}), transparent)` },
  above: { maskImage: `linear-gradient(to bottom, transparent, black ${FADE})` },
  below: { maskImage: `linear-gradient(to bottom, black calc(100% - ${FADE}), transparent)` },
  none: undefined,
} as const

function getFadeStyle(hasAbove: boolean, hasBelow: boolean) {
  if (hasAbove && hasBelow) return fadeStyles.both
  if (hasAbove) return fadeStyles.above
  if (hasBelow) return fadeStyles.below
  return fadeStyles.none
}

export function BroadcastQueue() {
  const { state, actions, meta } = useBroadcastPlaybackContext()
  const { broadcast, metadata, queueId } = meta
  const { activeItemId, isFullscreen, isFullscreenQueueOpen } = state
  const { selectItem } = actions
  const { edges, ref: queueRef } = useScrollFade<HTMLOListElement>()
  const itemCountLabel = `${broadcast.items.length} ${broadcast.items.length === 1 ? "item" : "items"}`

  useEffect(() => {
    const queue = queueRef.current
    const activeQueueItem = queue?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!queue || !activeQueueItem) return

    const queueBounds = queue.getBoundingClientRect()
    const itemBounds = activeQueueItem.getBoundingClientRect()
    const overflowAbove = itemBounds.top - queueBounds.top
    const overflowBelow = itemBounds.bottom - queueBounds.bottom

    // Scroll only the playlist; advancing tracks must not move the mobile player.
    if (overflowAbove < 0 || overflowBelow > 0) {
      queue.scrollBy({ top: overflowAbove < 0 ? overflowAbove : overflowBelow, behavior: "smooth" })
    }
  }, [activeItemId, isFullscreen, isFullscreenQueueOpen, queueRef])

  function renderItem(item: BroadcastItem) {
    const display = metadata.get(item.id)

    if (!display) return null

    return (
      <BroadcastQueueItem
        key={item.id}
        display={display}
        isActive={item.id === activeItemId}
        item={item}
        onSelect={selectItem}
      />
    )
  }

  return (
    <aside
      id={queueId}
      className={cn(
        "mx-0 flex max-h-none min-h-0 w-full min-w-0 max-w-full flex-col gap-2 pt-[max(1.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-1 tablet:mx-auto tablet:max-h-[max(16rem,42dvh)] tablet:max-w-112 tablet:pt-2 tablet:pr-[max(0.625rem,env(safe-area-inset-right))] tablet:pl-[max(0.625rem,env(safe-area-inset-left))]",
        "group-[:fullscreen]/video:max-h-none group-[:fullscreen]/video:w-[min(21rem,30vw)] group-[:fullscreen]/video:shrink-0 group-[:fullscreen]/video:bg-secondary",
        "group-[:fullscreen]/video:tablet:w-full group-[:fullscreen]/video:tablet:max-w-none group-[:fullscreen]/video:tablet:basis-[min(14rem,max(8rem,26dvh))] group-[:fullscreen]/video:tablet:pt-2 group-[:fullscreen]/video:tablet:pb-[max(0.5rem,env(safe-area-inset-bottom))]",
        !isFullscreenQueueOpen && "group-[:fullscreen]/video:hidden",
      )}
      aria-label="Broadcast queue"
    >
      <div className="px-1.5">
        <Label.sm className="block [overflow-wrap:anywhere]">{broadcast.title}</Label.sm>
        <Paragraph.xs className="text-quaternary">{`Playlist · ${itemCountLabel}`}</Paragraph.xs>
      </div>
      <ol
        ref={queueRef}
        className="flex min-h-0 flex-1 flex-col gap-0.5 sequence [--sequence-start:120ms] overflow-y-auto overscroll-y-contain has-[:focus-visible]:[mask-image:none]!"
        style={getFadeStyle(edges.hasAbove, edges.hasBelow)}
      >
        {broadcast.items.map(renderItem)}
      </ol>
    </aside>
  )
}
