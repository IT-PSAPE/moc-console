import type { BroadcastItem } from "@moc/types/broadcast/broadcast"
import { useCallback, useId, useRef, useState } from "react"
import { getCaptionCrossOrigin } from "./caption-track"

type CaptionAttempt = { itemKey: string | undefined; src: string | undefined; retry: number }
type CaptionStatus = "pending" | "loaded" | "failed"
type CaptionLoad = { attempt: CaptionAttempt; status: CaptionStatus }

function useCaptionTrack(item: BroadcastItem | null, mode: TextTrackMode) {
  const source = item?.captions?.publicUrl
  const itemKey = item && source ? JSON.stringify([item.id, item.publicUrl, source]) : undefined
  const [load, setLoad] = useState<CaptionLoad>(() => ({ attempt: { itemKey, src: source, retry: 0 }, status: "pending" }))
  const { attempt, status } = load

  if (attempt.itemKey !== itemKey) {
    setLoad({ attempt: { itemKey, src: source, retry: 0 }, status: "pending" })
  }

  const trackMode = status === "failed" ? "disabled" : mode
  const attach = useCallback(function attach(element: HTMLTrackElement | null) {
    if (!element) return

    function settle(nextStatus: CaptionStatus): void {
      setLoad((current) => current.attempt === attempt ? { attempt, status: nextStatus } : current)
    }

    function handleLoad(): void {
      settle("loaded")
    }

    function handleError(): void {
      settle("failed")
    }

    element.addEventListener("load", handleLoad)
    element.addEventListener("error", handleError)
    element.track.mode = trackMode

    return function detach(): void {
      element.removeEventListener("load", handleLoad)
      element.removeEventListener("error", handleError)
    }
  }, [attempt, trackMode])

  function retry(): void {
    if (!source || status !== "failed") return

    // A new element resets native track state. The query also bypasses a cached failure.
    const url = new URL(source, document.baseURI)
    const retry = attempt.retry + 1
    url.searchParams.set("caption-retry", `${Date.now()}-${retry}`)
    setLoad({ attempt: { itemKey, src: url.href, retry }, status: "pending" })
  }

  return {
    track: attempt.src ? { crossOrigin: getCaptionCrossOrigin(attempt.src, document.baseURI), key: JSON.stringify([attempt.itemKey, attempt.retry]), src: attempt.src } : null,
    attach,
    status,
    isRetrying: status === "pending" && attempt.retry > 0,
    retry,
  }
}

export function useBroadcastCaptions([firstItem, secondItem]: [BroadcastItem | null, BroadcastItem | null], activeDeck: 0 | 1) {
  const [captionsEnabled, setCaptionsEnabled] = useState(false)
  const captionsButton = useRef<HTMLButtonElement>(null)
  const captionFeedbackId = useId()

  const setCaptionsButton = useCallback(function setCaptionsButton(element: HTMLButtonElement | null): void {
    captionsButton.current = element
  }, [])

  function modeForDeck(deck: 0 | 1): TextTrackMode {
    if (!captionsEnabled) return "disabled"
    return activeDeck === deck ? "showing" : "hidden"
  }

  const first = useCaptionTrack(firstItem, modeForDeck(0))
  const second = useCaptionTrack(secondItem, modeForDeck(1))
  const active = activeDeck === 0 ? first : second

  function toggleCaptions(): void {
    setCaptionsEnabled((enabled) => !enabled)
  }

  function retryCaptions(): void {
    active.retry()
    captionsButton.current?.focus({ preventScroll: true })
  }

  const activeFeedback = active.isRetrying ? "retrying" : active.status === "failed" ? "failed" : null
  const captionFeedback = captionsEnabled ? activeFeedback : null

  return {
    state: { captionsEnabled, captionFeedback, firstCaptionTrack: first.track, secondCaptionTrack: second.track },
    actions: { toggleCaptions, retryCaptions, setCaptionsButton, setFirstTrack: first.attach, setSecondTrack: second.attach },
    meta: { captionFeedbackId },
  }
}
