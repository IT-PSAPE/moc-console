import { cn } from "@moc/utils/cn"
import { useBroadcastItemDisplay, useBroadcastPlaybackContext } from "./broadcast-playback-provider"
import { BroadcastCover } from "./broadcast-cover"

export function BroadcastArtwork() {
  const { state } = useBroadcastPlaybackContext()
  const isAtRest = !state.isPlaying && !state.isBuffering
  const display = useBroadcastItemDisplay(state.activeItem?.id)

  return (
    <BroadcastCover
      className={cn("aspect-square w-full max-w-none rounded-xl transition-[scale] duration-sheet ease-spring tablet:max-w-[min(16rem,65vw,34svh)]", isAtRest && "scale-92")}
      coverUrl={display?.coverUrl ?? null}
      iconClassName="size-10"
      title={display?.title ?? ""}
    />
  )
}
