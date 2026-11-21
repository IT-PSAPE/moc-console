import type { ChangeEvent, RefObject } from "react"
import { useEffect, useRef, useState } from "react"
import { canSetMediaVolume } from "./broadcast-capabilities"

export function useBroadcastVolume(mediaRefs: RefObject<Array<HTMLMediaElement | null>>) {
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [canSetVolume] = useState(canSetMediaVolume)
  const lastAudibleVolumeRef = useRef(1)

  useEffect(() => {
    mediaRefs.current.forEach((element) => {
      if (element) {
        element.muted = isMuted
        element.volume = volume
      }
    })
  }, [isMuted, mediaRefs, volume])

  function toggleMuted() {
    if (isMuted || volume === 0) {
      const restoredVolume = Math.max(lastAudibleVolumeRef.current, 0.05)
      setVolume(restoredVolume)
      setIsMuted(false)
      return
    }

    setIsMuted(true)
  }

  function changeVolume(event: ChangeEvent<HTMLInputElement>) {
    const nextVolume = Number(event.currentTarget.value)
    if (nextVolume > 0) {
      lastAudibleVolumeRef.current = nextVolume
    }
    setVolume(nextVolume)
    setIsMuted(nextVolume === 0)
  }

  return { state: { canSetVolume, isMuted, volume }, actions: { changeVolume, toggleMuted } }
}
