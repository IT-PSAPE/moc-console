import { useCallback, useEffect, useRef, useState } from "react"
import { findBookingItemFromScan } from "@moc/utils/equipment-scan"
import { randomId } from "@moc/utils/random-id"
import type { TelegramWebApp } from "@/lib/telegram-web-app"
import type { MiniAppEquipmentItem, MiniAppScanMode } from "@moc/notifications"
import type { BookingScanResult, BookingScanSubmission } from "./use-mini-app-detail"

type UseEquipmentScanOptions = {
  bookingId: string
  items: MiniAppEquipmentItem[]
  scanMode: MiniAppScanMode | null
  webApp: TelegramWebApp | null
  onSubmit: (submission: BookingScanSubmission) => Promise<BookingScanResult | undefined>
}

type ScanSession = { key: string; scannedItemIds: ReadonlySet<string> }
type ScanSubmission = ScanSession & { idempotencyKey: string }

// Drives Telegram's native showScanQrPopup as a continuous scan session: the
// popup stays open between scans (the callback always returns false), each
// match is ticked off with haptic feedback, and once every item is scanned
// the popup is closed and the scan is submitted automatically. "Done" submits
// early with whatever has been scanned. Starting the scan automatically for a
// "sc_<bookingId>" launch target is the caller's concern (see
// equipment-scan-section.tsx) — this hook only exposes `start`.
export function useEquipmentScan({ bookingId, items, scanMode, webApp, onSubmit }: UseEquipmentScanOptions) {
  // Scan progress is session-local and keyed by booking and scan mode, so a
  // different booking — or the return scan after a check-out — starts fresh.
  // Adjusting state during render (rather than in an effect) avoids an extra
  // render and matches the console's own booking-scan progress pattern.
  const sessionKey = `${bookingId}:${scanMode ?? "none"}`
  const [session, setSession] = useState<ScanSession>(() => ({ key: sessionKey, scannedItemIds: new Set() }))
  let scannedItemIds = session.scannedItemIds
  if (session.key !== sessionKey) {
    scannedItemIds = new Set()
    setSession({ key: sessionKey, scannedItemIds })
  }

  const [scanningSession, setScanningSession] = useState<string | null>(null)
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
  const sessionKeyRef = useRef(sessionKey)
  const scannedItemIdsRef = useRef(scannedItemIds)
  const itemsRef = useRef(items)
  const submissionRef = useRef<ScanSubmission | null>(null)

  useEffect(() => {
    sessionKeyRef.current = sessionKey
    scannedItemIdsRef.current = scannedItemIds
  }, [scannedItemIds, sessionKey])

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  const submit = useCallback(async () => {
    if (!scanMode || sessionKeyRef.current !== sessionKey) return
    const scannedItemIds = scannedItemIdsRef.current
    let submission = submissionRef.current
    if (submission?.key !== sessionKey || submission.scannedItemIds !== scannedItemIds) {
      submission = { key: sessionKey, scannedItemIds, idempotencyKey: randomId() }
      submissionRef.current = submission
    }

    const result = await onSubmit({
      bookingId,
      mode: scanMode,
      scannedItemIds: Array.from(submission.scannedItemIds),
      idempotencyKey: submission.idempotencyKey,
    })
    if (!result || submissionRef.current !== submission) return
    setFailure(result.retryError === null ? null : { key: sessionKey, message: result.retryError })
  }, [bookingId, onSubmit, scanMode, sessionKey])

  const finish = useCallback(() => {
    webApp?.closeScanQrPopup()
    setScanningSession(null)
    void submit()
  }, [submit, webApp])

  const handleScanned = useCallback((rawValue: string): boolean => {
    if (sessionKeyRef.current !== sessionKey) return false
    const match = findBookingItemFromScan(itemsRef.current, rawValue)

    if (!match) {
      webApp?.HapticFeedback.notificationOccurred("error")
      return false
    }

    if (scannedItemIdsRef.current.has(match.id)) {
      webApp?.HapticFeedback.notificationOccurred("warning")
      return false
    }

    webApp?.HapticFeedback.notificationOccurred("success")
    const next = new Set(scannedItemIdsRef.current)
    next.add(match.id)
    scannedItemIdsRef.current = next
    setSession({ key: sessionKey, scannedItemIds: next })

    if (next.size >= itemsRef.current.length && itemsRef.current.length > 0) {
      finish()
    }

    return false
  }, [finish, sessionKey, webApp])

  const start = useCallback(() => {
    if (!webApp || !scanMode) {
      return
    }

    setFailure(null)
    setScanningSession(sessionKey)
    webApp.showScanQrPopup({ text: "Scan an item" }, handleScanned)
  }, [handleScanned, scanMode, sessionKey, webApp])

  const scannedCount = scannedItemIds.size
  const totalCount = items.length
  const isComplete = totalCount > 0 && scannedCount >= totalCount

  return {
    state: {
      isScanning: scanningSession === sessionKey,
      scannedItemIds,
      scannedCount,
      totalCount,
      isComplete,
      submitError: failure?.key === sessionKey ? failure.message : null,
    },
    actions: { start, finish, retrySubmission: submit },
    meta: {},
  }
}
