export type MediaSessionDisplay = { artist: string | null; coverUrl: string | null; title: string }

export type MediaSessionHandlers = {
  nexttrack: (() => void) | null
  pause: () => void
  play: () => void
  previoustrack: (() => void) | null
  seekbackward: (offset: number) => void
  seekforward: (offset: number) => void
  seekto: (time: number) => void
}

export const DEFAULT_SEEK_OFFSET_SECONDS = 10

export function buildMediaMetadataInit(display: MediaSessionDisplay, album: string): MediaMetadataInit {
  return {
    title: display.title,
    artist: display.artist ?? album,
    album,
    artwork: display.coverUrl ? [{ src: display.coverUrl }] : [],
  }
}

/** `setPositionState` throws unless the duration is finite and the position lies inside it. */
export function toPositionState(position: number, duration: number): MediaPositionState | null {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return null
  return { duration, playbackRate: 1, position: Math.min(Math.max(position, 0), duration) }
}

type SeekDetails = MediaSessionActionDetails | undefined

export function getSeekOffset(details: SeekDetails): number {
  const offset = details?.seekOffset
  return typeof offset === "number" && Number.isFinite(offset) && offset > 0 ? offset : DEFAULT_SEEK_OFFSET_SECONDS
}

/**
 * Registers every handler the browser accepts and returns a function that
 * clears them. Browsers throw for actions they do not support.
 */
export function bindMediaSessionHandlers(session: Pick<MediaSession, "setActionHandler">, handlers: MediaSessionHandlers): () => void {
  const bound: MediaSessionAction[] = []

  function bind(action: MediaSessionAction, handler: MediaSessionActionHandler | null): void {
    if (!handler) return
    try {
      session.setActionHandler(action, handler)
      bound.push(action)
    } catch {
      // Unsupported on this browser.
    }
  }

  function handleSeekTo(details: MediaSessionActionDetails): void {
    if (typeof details.seekTime === "number") handlers.seekto(details.seekTime)
  }

  function handleSeekBackward(details: MediaSessionActionDetails): void {
    handlers.seekbackward(getSeekOffset(details))
  }

  function handleSeekForward(details: MediaSessionActionDetails): void {
    handlers.seekforward(getSeekOffset(details))
  }

  bind("play", handlers.play)
  bind("pause", handlers.pause)
  bind("previoustrack", handlers.previoustrack)
  bind("nexttrack", handlers.nexttrack)
  bind("seekto", handleSeekTo)
  bind("seekbackward", handleSeekBackward)
  bind("seekforward", handleSeekForward)

  return function unbind(): void {
    for (const action of bound) {
      try {
        session.setActionHandler(action, null)
      } catch {
        // Already unsupported.
      }
    }
  }
}
