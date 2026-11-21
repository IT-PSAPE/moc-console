export type PlaybackStatus = "ready" | "playing" | "buffering" | "paused"

type PlaybackStatusInput = { hasStarted: boolean; isBuffering: boolean; isPlaying: boolean }

export const PLAYBACK_STATUS_LABELS: Record<PlaybackStatus, string> = {
  ready: "Ready",
  playing: "Now playing",
  buffering: "Buffering",
  paused: "Paused",
}

/** Nothing is called "Now playing" until playback has actually started. */
export function getPlaybackStatus({ hasStarted, isBuffering, isPlaying }: PlaybackStatusInput): PlaybackStatus {
  if (isPlaying) return isBuffering ? "buffering" : "playing"
  return hasStarted ? "paused" : "ready"
}
