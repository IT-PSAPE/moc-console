import type { RefObject } from "react"
import { useEffect, useEffectEvent, useState } from "react"

type MediaDeck = 0 | 1

type ActiveMediaEventsOptions = {
  activeDeck: MediaDeck
  activeItemKey: string
  mediaRefs: RefObject<Array<HTMLMediaElement | null>>
  onPause: (element: HTMLMediaElement) => void
  onPlay: (element: HTMLMediaElement) => void
}

// HAVE_FUTURE_DATA: enough buffered to keep playing for a moment.
const HAVE_FUTURE_DATA = 3
const BUFFERING_NOTICE_MS = 300
const BUFFERING_SYNC_EVENTS = ["waiting", "stalled", "playing", "canplay", "loadeddata", "emptied", "ended"] as const

/**
 * Mirrors the on-air deck into React state: position, duration, buffering, and
 * play/pause initiated outside the page (lock screen, headset, OS).
 */
export function useActiveMediaEvents({ activeDeck, activeItemKey, mediaRefs, onPause, onPlay }: ActiveMediaEventsOptions) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [loadedDuration, setLoadedDuration] = useState(0)
  const [isBuffering, setIsBuffering] = useState(false)
  const reportPause = useEffectEvent(onPause)
  const reportPlay = useEffectEvent(onPlay)

  useEffect(() => {
    const element = mediaRefs.current[activeDeck]

    if (!element) {
      return
    }

    const media: HTMLMediaElement = element
    let bufferingDelay: ReturnType<typeof setTimeout> | undefined

    function syncElapsed() {
      setElapsedSeconds(media.currentTime)
    }

    function syncDuration() {
      setLoadedDuration(Number.isFinite(media.duration) ? media.duration : 0)
    }

    // Every seek and track change waits for data for a moment. Only a wait long
    // enough to notice counts, so the controls hold still while scrubbing.
    function syncBuffering() {
      const isWaiting = !media.paused && media.readyState < HAVE_FUTURE_DATA
      if (isWaiting) {
        bufferingDelay ??= setTimeout(showBuffering, BUFFERING_NOTICE_MS)
        return
      }
      clearTimeout(bufferingDelay)
      bufferingDelay = undefined
      setIsBuffering(false)
    }

    function showBuffering() {
      setIsBuffering(true)
    }

    function handlePlay() {
      syncBuffering()
      if (!media.paused) reportPlay(media)
    }

    function handlePause() {
      syncBuffering()
      reportPause(media)
    }

    syncElapsed()
    syncDuration()
    syncBuffering()
    media.addEventListener("timeupdate", syncElapsed)
    media.addEventListener("seeked", syncElapsed)
    media.addEventListener("durationchange", syncDuration)
    media.addEventListener("loadedmetadata", syncDuration)
    media.addEventListener("play", handlePlay)
    media.addEventListener("pause", handlePause)
    for (const eventName of BUFFERING_SYNC_EVENTS) media.addEventListener(eventName, syncBuffering)

    return () => {
      clearTimeout(bufferingDelay)
      media.removeEventListener("timeupdate", syncElapsed)
      media.removeEventListener("seeked", syncElapsed)
      media.removeEventListener("durationchange", syncDuration)
      media.removeEventListener("loadedmetadata", syncDuration)
      media.removeEventListener("play", handlePlay)
      media.removeEventListener("pause", handlePause)
      for (const eventName of BUFFERING_SYNC_EVENTS) media.removeEventListener(eventName, syncBuffering)
    }
  }, [activeDeck, activeItemKey, mediaRefs])

  return { elapsedSeconds, isBuffering, loadedDuration, setElapsedSeconds }
}
