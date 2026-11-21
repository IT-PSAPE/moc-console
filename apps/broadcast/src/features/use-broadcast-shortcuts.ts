import { useEffect, useEffectEvent } from "react"
import { getBroadcastShortcut, SHORTCUT_SEEK_SECONDS, type BroadcastShortcut } from "./broadcast-shortcuts"

type BroadcastShortcutActions = {
  seekBy: (offsetSeconds: number) => void
  toggleMuted: () => void
  togglePlayback: () => void
}

/** Desktop keyboard control: Space/K play-pause, arrows seek, M mute. */
export function useBroadcastShortcuts({ seekBy, toggleMuted, togglePlayback }: BroadcastShortcutActions) {
  const runShortcut = useEffectEvent((shortcut: BroadcastShortcut) => {
    if (shortcut === "toggle") togglePlayback()
    else if (shortcut === "mute") toggleMuted()
    else seekBy(shortcut === "seekForward" ? SHORTCUT_SEEK_SECONDS : -SHORTCUT_SEEK_SECONDS)
  })

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const shortcut = getBroadcastShortcut(event)
      if (!shortcut) return
      event.preventDefault()
      runShortcut(shortcut)
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [])
}
