import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { createContext, useContext, useId, type ReactNode } from "react"
import { useBroadcastCaptions } from "./use-broadcast-captions"
import { useBroadcastConnection } from "./use-broadcast-connection"
import { useBroadcastMediaSession } from "./use-broadcast-media-session"
import { useBroadcastPlayback } from "./use-broadcast-playback"
import { useBroadcastShortcuts } from "./use-broadcast-shortcuts"
import { useBroadcastMetadata, type BroadcastItemDisplay, type BroadcastMetadataMap } from "./use-broadcast-metadata"

type BroadcastPlaybackContextValue = ReturnType<typeof useBroadcastPlayback> & ReturnType<typeof useBroadcastCaptions> & ReturnType<typeof useBroadcastConnection> & {
  meta: {
    broadcast: Broadcast
    metadata: BroadcastMetadataMap
    queueId: string
  }
}

const BroadcastPlaybackContext = createContext<BroadcastPlaybackContextValue | null>(null)

export function BroadcastPlaybackProvider({ broadcast, children }: { broadcast: Broadcast; children: ReactNode }) {
  const queueId = useId()
  const playback = useBroadcastPlayback(broadcast)
  const captions = useBroadcastCaptions(playback.state.deckItems, playback.state.activeDeck)
  const metadata = useBroadcastMetadata(broadcast.items, playback.state.activeItem)
  const { activeItem, durationSeconds, elapsedSeconds, isPlaying, playbackError } = playback.state
  const connection = useBroadcastConnection({ isPlaying, playbackError, resume: playback.actions.resumePlayback })

  useBroadcastShortcuts(playback.actions)
  useBroadcastMediaSession({
    actions: playback.actions,
    broadcastTitle: broadcast.title,
    display: activeItem ? metadata.get(activeItem.id) ?? null : null,
    durationSeconds,
    elapsedSeconds,
    hasQueueSteps: broadcast.items.length > 1,
    isPlaying,
  })

  const context = {
    state: { ...playback.state, ...captions.state, ...connection.state },
    actions: { ...playback.actions, ...captions.actions },
    meta: { broadcast, metadata, queueId, ...captions.meta },
  }

  return (
    <BroadcastPlaybackContext.Provider value={context}>
      {children}
    </BroadcastPlaybackContext.Provider>
  )
}

export function useBroadcastPlaybackContext() {
  const context = useContext(BroadcastPlaybackContext)

  if (!context) {
    throw new Error("Broadcast player parts must be used within BroadcastPlayer.Root")
  }

  return context
}

/** Display metadata for one item, falling back to its stored file name. */
export function useBroadcastItemDisplay(itemId: string | undefined): BroadcastItemDisplay | null {
  const { meta } = useBroadcastPlaybackContext()

  return itemId ? meta.metadata.get(itemId) ?? null : null
}
