import { acquireItemMetadata, type BroadcastItemMetadata, type BroadcastMetadataResource } from "@/data/fetch-item-metadata"
import type { BroadcastItem } from "@moc/types/broadcast/broadcast"
import { useEffect, useMemo, useRef, useState } from "react"
import { formatItemTitle } from "./broadcast-format"

export type BroadcastItemDisplay = {
  artist: string | null
  coverUrl: string | null
  title: string
}

export type BroadcastMetadataMap = Map<string, BroadcastItemDisplay>

function toDisplay(item: BroadcastItem, metadata: BroadcastItemMetadata | undefined): BroadcastItemDisplay {
  return {
    artist: metadata?.artist ?? null,
    coverUrl: metadata?.coverUrl ?? null,
    // The embedded title wins over the stored one, which is only ever the
    // uploaded file name.
    title: metadata?.title?.trim() || formatItemTitle(item.title),
  }
}

/**
 * Reads embedded tags for every item in the playlist. Tags are fetched one at a
 * time so a long playlist does not open a request per item at once. A removed
 * track keeps its metadata only while it is still playing.
 */
export function useBroadcastMetadata(items: BroadcastItem[], activeItem: BroadcastItem | null = null): BroadcastMetadataMap {
  const [metadataByUrl, setMetadataByUrl] = useState<Map<string, BroadcastItemMetadata>>(new Map())
  const retained = useRef<Map<string, BroadcastMetadataResource>>(new Map())
  const displayedItems = useMemo(() => {
    if (!activeItem || items.some((item) => item.id === activeItem.id && item.publicUrl === activeItem.publicUrl)) return items
    return [...items, activeItem]
  }, [activeItem, items])

  useEffect(() => {
    let cancelled = false
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    const resources = new Map<string, BroadcastMetadataResource>()
    for (const item of displayedItems) {
      if (!resources.has(item.publicUrl)) resources.set(item.publicUrl, acquireItemMetadata(item.publicUrl))
    }
    for (const resource of retained.current.values()) resource.release()
    retained.current = resources

    async function loadAll() {
      const pending = [...resources]
      let retryNeeded = false
      for (const [url, resource] of pending) {
        const metadata = await resource.read()
        if (cancelled) return
        if (!metadata) retryNeeded = true

        setMetadataByUrl((current) => {
          const next = new Map([...current].filter(([key]) => resources.has(key)))
          if (metadata) next.set(url, metadata)
          else next.delete(url)
          return next
        })
      }
      if (!pending.length && !cancelled) setMetadataByUrl(new Map())
      if (retryNeeded && !cancelled) retryTimer = setTimeout(() => void loadAll(), 30_000)
    }

    void loadAll()

    return () => {
      cancelled = true
      if (retryTimer !== null) clearTimeout(retryTimer)
    }
  }, [displayedItems])

  useEffect(() => () => {
    for (const resource of retained.current.values()) resource.release()
    retained.current.clear()
  }, [])

  const display: BroadcastMetadataMap = new Map()

  for (const item of displayedItems) {
    display.set(item.id, toDisplay(item, metadataByUrl.get(item.publicUrl)))
  }

  return display
}
