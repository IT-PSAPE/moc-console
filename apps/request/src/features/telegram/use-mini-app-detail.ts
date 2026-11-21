import { useCallback, useRef, useState } from "react"
import { postTelegramMiniApp } from "@/data/telegram-mini-app"
import type {
  MiniAppDetail,
  MiniAppErrorCode,
  MiniAppRequest,
  MiniAppResponse,
  MiniAppTarget,
  MiniAppViewer,
  TelegramAction,
  TelegramActionEntityType,
} from "@moc/notifications"

export type MiniAppDetailPhase = "idle" | "loading" | "ready" | "error"

type UseMiniAppDetailOptions = {
  target: MiniAppTarget | null
  initData: string
}
type DetailRequest = Extract<MiniAppRequest, { op: "view" | "action" | "booking.scan_complete" }>
type PendingMutation = Exclude<DetailRequest["op"], "view">
export type BookingScanSubmission = Omit<Extract<DetailRequest, { op: "booking.scan_complete" }>, "op" | "initData">
export type BookingScanResult = { retryError: string | null }

export function useMiniAppDetail({ target, initData }: UseMiniAppDetailOptions) {
  const [phase, setPhase] = useState<MiniAppDetailPhase>("idle")
  const [detail, setDetail] = useState<MiniAppDetail | null>(null)
  const [viewer, setViewer] = useState<MiniAppViewer | null>(null)
  const [errorCode, setErrorCode] = useState<MiniAppErrorCode | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null)
  const requestPending = useRef(false)

  const applyResponse = useCallback((response: MiniAppResponse) => {
    if (response.ok) {
      setViewer(response.viewer)
      setDetail(response.detail)
      setErrorCode(null)
      setErrorMessage(null)
      setPhase("ready")
    } else {
      setErrorCode(response.error)
      setErrorMessage(response.message)
      setPhase("error")
    }
  }, [])

  const runRequest = useCallback(async (request: DetailRequest): Promise<BookingScanResult | undefined> => {
    // Each reply is a full snapshot. Keep competing writes and reads from
    // publishing snapshots out of order, including before React re-renders.
    if (requestPending.current) return
    requestPending.current = true

    if (request.op === "view") setPhase("loading")
    else setPendingMutation(request.op)

    try {
      const response = await postTelegramMiniApp(request)
      if (request.op === "booking.scan_complete" && !response.ok && response.error === "invalid") {
        return { retryError: response.message }
      }
      applyResponse(response)
      return { retryError: null }
    } finally {
      requestPending.current = false
      if (request.op !== "view") setPendingMutation(null)
    }
  }, [applyResponse])

  // The initial (and any target-change) load is triggered by the consumer
  // (MiniAppProvider) so this hook's own setState calls aren't invoked from
  // an effect defined in this same file.
  const load = useCallback(async (): Promise<void> => {
    if (target && initData) await runRequest({ op: "view", initData, target })
  }, [initData, runRequest, target])

  const runAction = useCallback(async (entityType: TelegramActionEntityType, entityId: string, action: TelegramAction): Promise<void> => {
    if (initData) await runRequest({ op: "action", initData, entityType, entityId, action })
  }, [initData, runRequest])

  const completeBookingScan = useCallback(async (submission: BookingScanSubmission): Promise<BookingScanResult | undefined> => {
    if (initData) return runRequest({ op: "booking.scan_complete", initData, ...submission })
  }, [initData, runRequest])

  return {
    state: { phase, detail, viewer, errorCode, errorMessage, pendingMutation },
    actions: { reload: load, runAction, completeBookingScan, setDetail },
    meta: { target, initData },
  }
}
