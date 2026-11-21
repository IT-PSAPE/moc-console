import { useEffect, useEffectEvent } from "react"
import { bindMediaSessionHandlers, buildMediaMetadataInit, toPositionState, type MediaSessionDisplay } from "./media-session"

type MediaSessionActions = {
  moveToNext: () => void
  moveToPrevious: () => void
  pause: () => void
  play: () => void
  seekBy: (offsetSeconds: number) => void
  seekTo: (seconds: number) => void
}

type BroadcastMediaSessionOptions = {
  actions: MediaSessionActions
  broadcastTitle: string
  display: MediaSessionDisplay | null
  durationSeconds: number
  elapsedSeconds: number
  hasQueueSteps: boolean
  isPlaying: boolean
}

function getMediaSession(): MediaSession | null {
  return typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null
}

/** Lock-screen and notification controls. Every call is feature-detected and failure-tolerant. */
export function useBroadcastMediaSession({ actions, broadcastTitle, display, durationSeconds, elapsedSeconds, hasQueueSteps, isPlaying }: BroadcastMediaSessionOptions) {
  const title = display?.title ?? null
  const artist = display?.artist ?? null
  const coverUrl = display?.coverUrl ?? null
  const position = Math.floor(elapsedSeconds)
  const play = useEffectEvent(actions.play)
  const pause = useEffectEvent(actions.pause)
  const previous = useEffectEvent(actions.moveToPrevious)
  const next = useEffectEvent(actions.moveToNext)
  const seekTo = useEffectEvent(actions.seekTo)
  const seekBy = useEffectEvent(actions.seekBy)

  useEffect(() => {
    const session = getMediaSession()
    if (!session) return

    function startPlayback() {
      play()
    }

    function stopPlayback() {
      pause()
    }

    function seekToTime(seconds: number) {
      seekTo(seconds)
    }

    function stepBack() {
      previous()
    }

    function stepForward() {
      next()
    }

    function seekBackward(offset: number) {
      seekBy(-offset)
    }

    function seekForward(offset: number) {
      seekBy(offset)
    }

    return bindMediaSessionHandlers(session, {
      nexttrack: hasQueueSteps ? stepForward : null,
      pause: stopPlayback,
      play: startPlayback,
      previoustrack: hasQueueSteps ? stepBack : null,
      seekbackward: seekBackward,
      seekforward: seekForward,
      seekto: seekToTime,
    })
  }, [hasQueueSteps])

  useEffect(() => {
    const session = getMediaSession()
    if (!session) return

    try {
      session.metadata = title !== null && typeof MediaMetadata !== "undefined"
        ? new MediaMetadata(buildMediaMetadataInit({ artist, coverUrl, title }, broadcastTitle))
        : null
    } catch {
      session.metadata = null
    }
  }, [artist, broadcastTitle, coverUrl, title])

  useEffect(() => {
    const session = getMediaSession()
    if (!session) return

    session.playbackState = title === null ? "none" : isPlaying ? "playing" : "paused"
  }, [isPlaying, title])

  useEffect(() => {
    const session = getMediaSession()
    if (!session || typeof session.setPositionState !== "function") return

    try {
      const state = title === null ? null : toPositionState(position, durationSeconds)
      session.setPositionState(state ?? undefined)
    } catch {
      // Position reporting is optional.
    }
  }, [durationSeconds, position, title])

  useEffect(() => () => {
    const session = getMediaSession()
    if (!session) return
    session.metadata = null
    session.playbackState = "none"
  }, [])
}
