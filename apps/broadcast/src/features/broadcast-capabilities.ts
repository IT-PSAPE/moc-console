type FullscreenDocument = Pick<Document, "fullscreenEnabled"> & { documentElement?: { requestFullscreen?: unknown } }

/** Fullscreen is offered only where the element API exists and the browser allows it (not iPhone Safari). */
export function canUseFullscreen(doc: FullscreenDocument | undefined = typeof document === "undefined" ? undefined : document): boolean {
  return Boolean(doc?.fullscreenEnabled && typeof doc.documentElement?.requestFullscreen === "function")
}

/** iOS ignores writes to `volume`; a value that does not stick means the control would do nothing. */
export function probeMediaVolume(media: { volume: number }): boolean {
  const original = media.volume
  media.volume = 0.5
  const sticks = media.volume === 0.5
  media.volume = original
  return sticks
}

let cachedVolumeSettable: boolean | undefined

export function canSetMediaVolume(): boolean {
  if (cachedVolumeSettable === undefined) {
    try {
      cachedVolumeSettable = typeof Audio === "undefined" ? false : probeMediaVolume(new Audio())
    } catch {
      cachedVolumeSettable = false
    }
  }
  return cachedVolumeSettable
}

export function getInitialOnlineState(nav: { onLine?: boolean } | undefined = typeof navigator === "undefined" ? undefined : navigator): boolean {
  return nav?.onLine !== false
}
