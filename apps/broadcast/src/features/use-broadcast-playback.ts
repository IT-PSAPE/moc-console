import type { Broadcast, BroadcastItem } from "@moc/types/broadcast/broadcast"
import type { ChangeEvent } from "react"
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import {
  getMediaSourceKey,
  getNextPlaybackItem,
  getPreviousPlaybackItem,
} from "./playback-sequence"
import { useBroadcastFullscreen } from "./use-broadcast-fullscreen"

type MediaDeck = 0 | 1
type PlaybackAttempt = { element: HTMLMediaElement; sourceKey: string }
type QueueAdvance = { limit: number; failedSources: Set<string> }

function getOtherDeck(deck: MediaDeck): MediaDeck {
  return deck === 0 ? 1 : 0
}

export function useBroadcastPlayback(broadcast: Broadcast) {
  const [activeItem, setActiveItem] = useState<BroadcastItem | null>(broadcast.items[0] ?? null)
  const [activeDeck, setActiveDeck] = useState<MediaDeck>(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [playbackError, setPlaybackError] = useState<string | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [loadedDuration, setLoadedDuration] = useState(0)
  const lastAudibleVolumeRef = useRef(1)
  const mediaRefs = useRef<Array<HTMLMediaElement | null>>([null, null])
  const playAttempt = useRef<PlaybackAttempt | null>(null)
  const queueAdvance = useRef<QueueAdvance | null>(null)
  const fullscreen = useBroadcastFullscreen(setPlaybackError)

  // Let a playing item finish across a queue update. A paused deck follows the latest queue.
  const queuedItem = broadcast.items.find((item) => item.id === activeItem?.id)
  const resolvedActiveItem = (isPlaying ? activeItem : queuedItem) ?? broadcast.items[0] ?? null
  const activeItemId = resolvedActiveItem?.id ?? ""
  const activeItemKey = resolvedActiveItem ? getMediaSourceKey(resolvedActiveItem) : ""
  const nextItem = useMemo(
    () => (resolvedActiveItem ? getNextPlaybackItem(broadcast.items, resolvedActiveItem.id) : null),
    [broadcast.items, resolvedActiveItem],
  )
  const nextItemKey = nextItem ? getMediaSourceKey(nextItem) : ""
  const preloadItemKey = activeItemKey === nextItemKey ? "" : nextItemKey
  const preloadItem = preloadItemKey ? nextItem : null
  const inactiveDeck = getOtherDeck(activeDeck)
  const deckItems: [BroadcastItem | null, BroadcastItem | null] = activeDeck === 0
    ? [resolvedActiveItem, preloadItem]
    : [preloadItem, resolvedActiveItem]
  // The stored duration lets the scrubber render a real track before the
  // browser has any metadata for the current item.
  const durationSeconds = loadedDuration || resolvedActiveItem?.durationSeconds || 0

  const pausePlayback = useCallback(function pausePlayback(): void {
    queueAdvance.current = null
    playAttempt.current = null
    mediaRefs.current.forEach((element) => element?.pause())
    setIsPlaying(false)
  }, [])

  function stopAfterPlaybackFailure(error: unknown): void {
    pausePlayback()
    setPlaybackError(error instanceof DOMException && error.name === "NotAllowedError"
      ? "Playback needs a user interaction to continue."
      : "This media could not be played.")
  }

  const playMedia = useCallback(function playMedia(deck: MediaDeck, sourceKey: string, onFailure: (error: unknown) => void): void {
    const element = mediaRefs.current[deck]
    if (!element || !sourceKey) return
    if (playAttempt.current?.element === element && playAttempt.current.sourceKey === sourceKey) return

    const advance = queueAdvance.current
    const attempt = { element, sourceKey }
    playAttempt.current = attempt
    if (element.error) {
      // A failed preload already told us this item cannot continue the handoff.
      if (advance) {
        onFailure(element.error)
        return
      }

      const resumeAt = element.currentTime
      element.load()
      if (resumeAt > 0) element.currentTime = resumeAt
    }

    void element.play().then(
      () => {
        if (playAttempt.current === attempt) queueAdvance.current = null
      },
      (error: unknown) => {
        if (playAttempt.current === attempt) onFailure(error)
      },
    )
  }, [])

  function promoteItem(item: BroadcastItem) {
    const activeElement = mediaRefs.current[activeDeck]
    const isPreloaded = preloadItemKey === getMediaSourceKey(item)

    playAttempt.current = null
    activeElement?.pause()
    setPlaybackError(null)

    if (isPreloaded) {
      // Start a manual promotion inside the gesture. Automatic promotions
      // wait for the active deck and source to commit before handling failures.
      if (isPlaying && !queueAdvance.current) playMedia(inactiveDeck, preloadItemKey, stopAfterPlaybackFailure)
      setActiveDeck(inactiveDeck)
    } else if (activeElement) {
      activeElement.currentTime = 0
    }

    setActiveItem(item)
  }

  function handlePlaybackFailure(error: unknown): void {
    const advance = queueAdvance.current
    const blockedByAutoplay = error instanceof DOMException && error.name === "NotAllowedError"
    if (advance && !blockedByAutoplay) {
      advance.failedSources.add(activeItemKey)
      // Keep a fixed limit for this handoff even if the playlist changes.
      const candidate = advance.failedSources.size < advance.limit
        ? getNextPlaybackItem(broadcast.items, activeItemId, advance.failedSources)
        : null
      if (candidate) {
        promoteItem(candidate)
        return
      }
    }

    stopAfterPlaybackFailure(error)
  }

  const reportPlayFailure = useEffectEvent(handlePlaybackFailure)

  useEffect(() => {
    mediaRefs.current[inactiveDeck]?.load()
  }, [inactiveDeck, preloadItemKey])

  useEffect(() => {
    function reportFailure(error: unknown): void {
      reportPlayFailure(error)
    }

    if (isPlaying) playMedia(activeDeck, activeItemKey, reportFailure)
  }, [activeDeck, activeItemKey, isPlaying, playMedia])

  useEffect(() => () => {
    playAttempt.current = null
    queueAdvance.current = null
  }, [])

  useEffect(() => {
    const element = mediaRefs.current[activeDeck]

    if (!element) {
      return
    }

    function syncElapsed() {
      const media = mediaRefs.current[activeDeck]
      if (media) setElapsedSeconds(media.currentTime)
    }

    function syncDuration() {
      const media = mediaRefs.current[activeDeck]
      if (media) setLoadedDuration(Number.isFinite(media.duration) ? media.duration : 0)
    }

    syncElapsed()
    syncDuration()
    element.addEventListener("timeupdate", syncElapsed)
    element.addEventListener("seeked", syncElapsed)
    element.addEventListener("durationchange", syncDuration)
    element.addEventListener("loadedmetadata", syncDuration)

    return () => {
      element.removeEventListener("timeupdate", syncElapsed)
      element.removeEventListener("seeked", syncElapsed)
      element.removeEventListener("durationchange", syncDuration)
      element.removeEventListener("loadedmetadata", syncDuration)
    }
  }, [activeDeck, activeItemKey])

  useEffect(() => {
    mediaRefs.current.forEach((element) => {
      if (element) {
        element.muted = isMuted
        element.volume = volume
      }
    })
  }, [isMuted, volume])

  const setMediaElement = useCallback(function setMediaElement(deck: MediaDeck, element: HTMLMediaElement | null): void {
    const previous = mediaRefs.current[deck]
    if (playAttempt.current?.element === previous && previous !== element) {
      playAttempt.current = null
    }
    mediaRefs.current[deck] = element
  }, [])

  const setFirstMediaElement = useCallback(function setFirstMediaElement(element: HTMLMediaElement | null): void {
    setMediaElement(0, element)
  }, [setMediaElement])

  const setSecondMediaElement = useCallback(function setSecondMediaElement(element: HTMLMediaElement | null): void {
    setMediaElement(1, element)
  }, [setMediaElement])

  function startPlayback() {
    if (!resolvedActiveItem) return
    setPlaybackError(null)
    setActiveItem(resolvedActiveItem)
    playMedia(activeDeck, activeItemKey, stopAfterPlaybackFailure)
    setIsPlaying(true)
  }

  function restartCurrentItem() {
    const activeElement = mediaRefs.current[activeDeck]
    if (!activeElement) {
      return
    }

    activeElement.currentTime = 0
    setPlaybackError(null)

    if (!isPlaying) {
      return
    }

    playAttempt.current = null
    playMedia(activeDeck, activeItemKey, stopAfterPlaybackFailure)
  }

  function advanceToNext() {
    if (!resolvedActiveItem) {
      return
    }

    if (!nextItem) {
      setActiveItem(null)
      pausePlayback()
      return
    }

    if (activeItemKey === nextItemKey) {
      restartCurrentItem()
      return
    }

    promoteItem(nextItem)
  }

  function moveToNext() {
    queueAdvance.current = null
    advanceToNext()
  }

  function moveToPrevious() {
    queueAdvance.current = null
    if (!resolvedActiveItem) {
      return
    }

    const previousItem = getPreviousPlaybackItem(broadcast.items, resolvedActiveItem.id)
    if (!previousItem) {
      return
    }

    if (getMediaSourceKey(previousItem) === activeItemKey) {
      restartCurrentItem()
      return
    }

    promoteItem(previousItem)
  }

  function selectItem(itemId: string) {
    queueAdvance.current = null
    const item = broadcast.items.find((queueItem) => queueItem.id === itemId)
    if (item && getMediaSourceKey(item) !== activeItemKey) {
      promoteItem(item)
    }
  }

  function togglePlayback() {
    if (isPlaying) {
      pausePlayback()
      return
    }

    startPlayback()
  }

  function toggleMuted() {
    if (isMuted || volume === 0) {
      const restoredVolume = Math.max(lastAudibleVolumeRef.current, 0.05)
      setVolume(restoredVolume)
      setIsMuted(false)
      return
    }

    setIsMuted(true)
  }

  function seek(event: ChangeEvent<HTMLInputElement>) {
    const element = mediaRefs.current[activeDeck]
    const nextTime = Number(event.currentTarget.value)

    if (element) {
      element.currentTime = nextTime
    }

    setElapsedSeconds(nextTime)
  }

  function changeVolume(event: ChangeEvent<HTMLInputElement>) {
    const nextVolume = Number(event.currentTarget.value)
    if (nextVolume > 0) {
      lastAudibleVolumeRef.current = nextVolume
    }
    setVolume(nextVolume)
    setIsMuted(nextVolume === 0)
  }

  function isCurrentMedia(element: HTMLMediaElement): boolean {
    const attempt = playAttempt.current
    return element === mediaRefs.current[activeDeck] && attempt?.element === element && attempt.sourceKey === activeItemKey
  }

  function handleMediaEnded(element: HTMLMediaElement): void {
    if (!element.ended || !isCurrentMedia(element)) return

    if (nextItem && activeItemKey !== nextItemKey) {
      queueAdvance.current = { limit: broadcast.items.length, failedSources: new Set() }
    }
    advanceToNext()
  }

  function handleMediaError(element: HTMLMediaElement): void {
    if (element.error && isCurrentMedia(element)) handlePlaybackFailure(element.error)
  }

  return {
    state: {
      ...fullscreen.state,
      activeDeck,
      activeItem: resolvedActiveItem,
      activeItemId,
      deckItems,
      durationSeconds,
      elapsedSeconds,
      isMuted,
      isPlaying,
      playbackError,
      volume,
    },
    actions: {
      ...fullscreen.actions,
      changeVolume,
      moveToNext,
      moveToPrevious,
      seek,
      selectItem,
      setFirstMediaElement,
      handleMediaEnded,
      handleMediaError,
      setSecondMediaElement,
      toggleMuted,
      togglePlayback,
    },
  }
}
