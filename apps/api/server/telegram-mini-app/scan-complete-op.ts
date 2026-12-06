import { createHash } from "node:crypto"
import { withActor } from "@moc/backend/database"
import { renderScanNote, type MiniAppRequest, type MiniAppResponse, type MiniAppScanMode } from "@moc/notifications"
import type { PoolClient } from "pg"
import { BOOKING_SCAN_EVENT, enqueueOutboxEvent, processOutboxEvent } from "../notifications/outbox.js"
import { applyTelegramAction, getTelegramCheckoutBlock } from "../telegram-actions.js"
import { loadBooking } from "./store/booking-store.js"
import { findViewerByTelegramId, loadWorkspacePermissions } from "./store/viewer-store.js"
import { loadEntityDetailResponse, type MiniAppOpError } from "./view-op.js"

const TARGET_STATUS: Record<MiniAppScanMode, string> = { check_out: "checked_out", return: "returned" }
const REQUIRED_STATUS: Record<MiniAppScanMode, string> = { check_out: "booked", return: "checked_out" }

type ScanSubmission = Omit<Extract<MiniAppRequest, { op: "booking.scan_complete" }>, "op" | "initData">
type RecordedScan = { eventKey: string } | MiniAppOpError

const notLinked: MiniAppOpError = { ok: false, error: "not_linked", message: "Link your Telegram account in MOC Console first." }
const notFound: MiniAppOpError = { ok: false, error: "not_found", message: "That booking could not be found." }
const forbidden: MiniAppOpError = { ok: false, error: "forbidden", message: "You don't have permission to scan items." }
const invalidTransition: MiniAppOpError = { ok: false, error: "invalid_transition", message: "This booking is no longer in the expected state." }

async function recordScan(db: PoolClient, telegramUserId: string, { bookingId, mode, scannedItemIds, idempotencyKey }: ScanSubmission): Promise<RecordedScan> {
  const linked = await findViewerByTelegramId(telegramUserId, db)
  if (!linked) return notLinked

  // Serialize both new submissions and replays with other booking mutations.
  const locked = await db.query("SELECT id FROM public.bookings WHERE id=$1 FOR UPDATE", [bookingId])
  if (locked.rows.length === 0) return notFound
  const booking = await loadBooking(bookingId, db)
  if (!booking) return notFound

  const permissions = await loadWorkspacePermissions(booking.workspaceId, linked.userId, db)
  if (!permissions?.canRead) return { ok: false, error: "forbidden", message: "You don't have access to this workspace." }
  if (!permissions.canUpdate) return forbidden

  const scanned = new Set(scannedItemIds.map(id => id.toLowerCase()))
  // An already-open Mini App may still send the previous payload without a UUID.
  const submissionId = idempotencyKey ?? createHash("sha256").update([...scanned].sort().join(",")).digest("hex")
  const eventKey = `scan:${booking.workspaceId}:${booking.id}:${linked.userId}:${mode}:${submissionId}`
  const receipt = await db.query("SELECT 1 FROM public.notification_outbox WHERE event_key=$1", [eventKey])
  if (receipt.rows.length > 0) return { eventKey }

  let actorName = linked.name
  if (booking.status !== TARGET_STATUS[mode]) {
    if (booking.status !== REQUIRED_STATUS[mode]) return invalidTransition
    const result = await applyTelegramAction({ telegramUserId, entityType: "booking", entityId: bookingId, action: mode }, db)
    if (!result.ok) {
      switch (result.error) {
        case "not_linked": return notLinked
        case "not_found": return notFound
        case "forbidden": return forbidden
        case "invalid_transition": return invalidTransition
        default: return { ok: false, error: "invalid", message: "That scan can't be completed." }
      }
    }
    actorName = result.actorName
  }

  const missingNames = booking.items.filter(item => !scanned.has(item.id)).map(item => item.name)
  const itemCount = booking.items.length
  const note = renderScanNote({ mode, actorName, scannedCount: itemCount - missingNames.length, itemCount, missingNames })
  // The outbox row also serves as the receipt. Commit it with the status change.
  await enqueueOutboxEvent({
    workspaceId: booking.workspaceId,
    eventType: BOOKING_SCAN_EVENT,
    entityType: "booking",
    entityId: booking.id,
    eventKey,
    payload: { note, telegramActor: { source: "member", name: actorName } },
  }, db)
  return { eventKey }
}

export async function handleScanComplete(telegramUserId: string, submission: ScanSubmission): Promise<MiniAppResponse> {
  const result = await withActor({ userId: null, workspaceId: null, role: "moc_worker" }, db => recordScan(db, telegramUserId, submission)).catch((error: unknown): MiniAppOpError => {
    const block = getTelegramCheckoutBlock(error)
    if (!block) throw error
    return { ok: false, error: "invalid_transition", message: block }
  })
  if ("error" in result) return result

  try {
    await processOutboxEvent(result.eventKey)
  } catch (error) {
    console.error("Could not process the queued Telegram booking scan", { bookingId: submission.bookingId, error })
  }
  return loadEntityDetailResponse("booking", submission.bookingId, telegramUserId)
}
