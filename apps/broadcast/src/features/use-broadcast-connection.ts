import { useEffect, useEffectEvent, useRef, useState } from "react"
import { getInitialOnlineState } from "./broadcast-capabilities"

type BroadcastConnectionOptions = {
  isPlaying: boolean
  playbackError: string | null
  resume: () => void
}

/**
 * Tracks the browser's connection. Playback that was running when the
 * connection dropped and then failed resumes once the connection returns; a
 * pause the listener chose is left alone.
 */
export function useBroadcastConnection({ isPlaying, playbackError, resume }: BroadcastConnectionOptions) {
  const [isOnline, setIsOnline] = useState(getInitialOnlineState)
  const droppedWhilePlaying = useRef(false)

  const reportOffline = useEffectEvent(() => {
    droppedWhilePlaying.current = isPlaying
    setIsOnline(false)
  })

  const reportOnline = useEffectEvent(() => {
    setIsOnline(true)
    const shouldResume = droppedWhilePlaying.current && playbackError !== null
    droppedWhilePlaying.current = false
    if (shouldResume) resume()
  })

  useEffect(() => {
    function handleOffline() {
      reportOffline()
    }

    function handleOnline() {
      reportOnline()
    }

    window.addEventListener("offline", handleOffline)
    window.addEventListener("online", handleOnline)
    return () => {
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener("online", handleOnline)
    }
  }, [])

  return { state: { isOnline } }
}
