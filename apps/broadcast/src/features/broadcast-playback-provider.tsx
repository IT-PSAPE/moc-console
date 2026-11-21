import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { createContext, useContext, useId, type ReactNode } from "react"
import { useBroadcastCaptions } from "./use-broadcast-captions"
import { useBroadcastPlayback } from "./use-broadcast-playback"
import { useBroadcastMetadata, type BroadcastItemDisplay, type BroadcastMetadataMap } from "./use-broadcast-metadata"

type BroadcastPlaybackContextValue = ReturnType<typeof useBroadcastPlayback> & ReturnType<typeof useBroadcastCaptions> & {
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

  const context = {
    state: { ...playback.state, ...captions.state },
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
