// Follow-ups: every notification event that is not one of the five
// announcement (*.created) events. A follow-up never posts a new message on
// its own — it edits the entity's already-sent original announcement(s) in
// place (QUIET), optionally also posting a short reply to each one (LOUD),
// or deletes/marks-deleted the originals. See the shared Telegram contract's
// "Messaging model" section for the product rules this implements.
//
// IO is injected (see FollowUpIO) so the publish/delete/refresh flows —
// quiet vs loud, the delete fallback, idempotent reply keys — are directly
// unit-testable against a fake original instead of a live PostgreSQL + Telegram
// round trip. See follow-ups.test.ts.

import {
  appendAttributionFooter,
  appendUpdateFooter,
  formatDateTokens,
  readTelegramActorFromPayload,
  renderDeletedOriginal,
  renderTelegramAttribution,
  renderTemplate,
  toRichHtml,
  type InlineKeyboardMarkup,
  type NotificationEntityType,
  type TelegramAttribution,
  type TokenValues,
} from "@moc/notifications"
import { queryRows } from "@moc/backend/database"
import type { QueryResultRow } from "pg"
import { deleteTelegramMessageDetailed, editTelegramRichMessage, type TelegramSendDetailed } from "../telegram.js"
import { removeTelegramMessage } from "../telegram-message-removal.js"
import { resolveTemplate } from "./templates.js"
import { fetchFormatSettings, type FormatSettings } from "./format-settings.js"
import { buildFreshEntityTokens } from "./entity-tokens.js"
import { enqueueDelivery, processDeliveriesForEvent } from "./delivery-store.js"
import { notificationDestinationIsCurrent } from "./delivery-eligibility.js"
import { queueDeliveryCleanup } from "./delivery-cleanup.js"
import { NotificationRetryError } from "./retry-error.js"
import { loadNotificationKeyboard, syncRequestKeyboard } from "./notification-keyboard.js"

export type NotificationEntityRef = { entityType: NotificationEntityType; entityId: string }

export type OriginalRow = QueryResultRow & {
  id: string
  workspace_id: string
  event_type: string | null
  scope: "group" | "dm"
  route_id: string | null
  recipient_user_id: string | null
  chat_id: string
  thread_id: number | null
  text: string
  payload?: unknown
  telegram_message_id: number
  claim_token?: string
}

type ChangeNote = { note: string; at: string; eventKey?: string }

export type FollowUpIO = {
  fetchOriginals: (entityType: NotificationEntityType, entityId: string) => Promise<OriginalRow[]>
  isOriginalCurrent: (original: OriginalRow) => Promise<boolean>
  queueOriginalCleanup: (original: OriginalRow) => Promise<void>
  fetchOriginalsForCleanup: (entityType: NotificationEntityType, entityId: string) => Promise<OriginalRow[]>
  resolveTemplate: typeof resolveTemplate
  fetchFormatSettings: (workspaceId: string) => Promise<FormatSettings>
  buildFreshEntityTokens: (workspaceId: string, entityType: NotificationEntityType, entityId: string) => Promise<TokenValues>
  buildKeyboard: (entityType: NotificationEntityType, entityId: string) => Promise<InlineKeyboardMarkup | null>
  syncRequestKeyboard: typeof syncRequestKeyboard
  editOriginal: (chatId: string, messageId: number, html: string, keyboard: InlineKeyboardMarkup | null) => Promise<TelegramSendDetailed>
  deleteOriginal: (chatId: string, messageId: number) => Promise<{ ok: boolean; description?: string; errorCode?: number | null; retryAfterSeconds?: number | null }>
  enqueueDelivery: typeof enqueueDelivery
  processDeliveriesForEvent: typeof processDeliveriesForEvent
  persistKeyboard: (deliveryId: string, keyboard: InlineKeyboardMarkup | null, change?: ChangeNote) => Promise<void>
  markDeleted: (deliveryId: string, claimToken?: string) => Promise<void>
}

function logFollowUpFailure(action: string, ref: NotificationEntityRef, error: unknown): void {
  console.error(`Telegram follow-up failed (${action})`, {
    source: "notifications.follow-ups",
    entityType: ref.entityType,
    entityId: ref.entityId,
    error: error instanceof Error ? error.message : String(error),
  })
}

// Request assignment DMs sent before entity linkage was added still have the
// request ID in their delivery payload. Match those alongside linked messages.
async function findOriginals(entityType: NotificationEntityType, entityId: string, requireCurrentDestination: boolean): Promise<OriginalRow[]> {
  return queryRows<OriginalRow>(
    `SELECT id, workspace_id, event_type, scope, route_id, recipient_user_id,
       chat_id, thread_id, text, payload, claim_token, telegram_message_id::double precision AS telegram_message_id
     FROM public.notification_deliveries AS original
     WHERE status = 'sent' AND telegram_deleted_at IS NULL AND parent_delivery_id IS NULL
       AND telegram_message_id IS NOT NULL
       AND (NOT $3::boolean OR (cancelled_at IS NULL AND destination_origin<>'legacy_unknown'
         AND moc_private.notification_destination_is_current(workspace_id,scope,recipient_user_id,chat_id,thread_id,route_id))) AND (
         (entity_type = $1 AND entity_id = $2::uuid)
         OR ($1 = 'request' AND entity_id IS NULL AND scope = 'dm' AND event_type IS NULL
           AND event_key LIKE 'assignment.request:%' AND payload->>'parentId' = $2::text)
       )`,
    [entityType, entityId, requireCurrentDestination],
  )
}

async function persistKeyboard(deliveryId: string, keyboard: InlineKeyboardMarkup | null, change?: ChangeNote): Promise<void> {
  await queryRows(
    `UPDATE public.notification_deliveries SET reply_markup = $2::jsonb, claim_token = gen_random_uuid(),
       cleanup_pending = cleanup_pending OR cancelled_at IS NOT NULL,
       telegram_deleted_at = CASE WHEN cancelled_at IS NOT NULL THEN NULL ELSE telegram_deleted_at END,
       next_attempt_at = CASE WHEN cancelled_at IS NOT NULL THEN now() ELSE next_attempt_at END,
       payload = CASE WHEN $3::jsonb IS NULL THEN payload ELSE coalesce(payload, '{}'::jsonb) || jsonb_build_object('telegramChange', $3::jsonb) END
     WHERE id = $1`,
    [deliveryId, keyboard === null ? null : JSON.stringify(keyboard), change ? JSON.stringify(change) : null],
  )
}

async function markDeleted(deliveryId: string, claimToken?: string): Promise<void> {
  const updated = await queryRows("UPDATE public.notification_deliveries SET telegram_deleted_at = now(), cleanup_pending = false WHERE id = $1 AND claim_token = $2::uuid RETURNING id", [deliveryId, claimToken])
  if (updated.length === 0) throw new NotificationRetryError('Original changed during Telegram cleanup; retry deletion')
}

export const defaultFollowUpIO: FollowUpIO = {
  isOriginalCurrent: notificationDestinationIsCurrent,
  queueOriginalCleanup: (original) => queueDeliveryCleanup(original.id),
  fetchOriginals: (entityType, entityId) => findOriginals(entityType, entityId, true),
  fetchOriginalsForCleanup: (entityType, entityId) => findOriginals(entityType, entityId, false),
  resolveTemplate,
  fetchFormatSettings,
  buildFreshEntityTokens,
  buildKeyboard: loadNotificationKeyboard,
  syncRequestKeyboard,
  editOriginal: (chatId, messageId, html, keyboard) => editTelegramRichMessage(chatId, messageId, html, keyboard),
  deleteOriginal: (chatId, messageId) => deleteTelegramMessageDetailed(chatId, messageId),
  enqueueDelivery,
  processDeliveriesForEvent,
  persistKeyboard,
  markDeleted,
}

// Re-renders one original from the entity's live data (never from the
// delivery's stored, possibly stale, text), retaining creation attribution and
// the last visible change when a keyboard-only refresh is needed.
function storedChange(payload: unknown): ChangeNote | undefined {
  if (!payload || typeof payload !== "object" || !("telegramChange" in payload)) return undefined
  const change = payload.telegramChange
  if (!change || typeof change !== "object" || !("note" in change) || !("at" in change)) return undefined
  if (typeof change.note !== "string" || typeof change.at !== "string" || !Number.isFinite(Date.parse(change.at))) return undefined
  return { note: change.note, at: change.at, ...("eventKey" in change && typeof change.eventKey === "string" ? { eventKey: change.eventKey } : {}) }
}

async function refreshOriginal(
  io: FollowUpIO,
  original: OriginalRow,
  ref: NotificationEntityRef,
  change?: ChangeNote,
): Promise<boolean> {
  if (!await io.isOriginalCurrent(original)) return false
  if (original.event_type === null) {
    const keyboard = await io.syncRequestKeyboard(ref.entityId, original.chat_id, original.telegram_message_id)
    return persistRefreshedOriginal(io, original, keyboard, change)
  }
  const [template, format, tokens, keyboard] = await Promise.all([
    io.resolveTemplate(original.workspace_id, "group", original.event_type as Parameters<typeof resolveTemplate>[2]),
    io.fetchFormatSettings(original.workspace_id),
    io.buildFreshEntityTokens(original.workspace_id, ref.entityType, ref.entityId),
    io.buildKeyboard(ref.entityType, ref.entityId),
  ])
  const rendered = renderTemplate(template, formatDateTokens(tokens, format.timezone, format.dateFormat))
  const created = appendAttributionFooter(toRichHtml(rendered), { ...readTelegramActorFromPayload(original.payload), action: "created" })
  const latest = change ?? storedChange(original.payload)
  const html = latest ? appendUpdateFooter(created, latest.note, new Date(latest.at)) : created
  if (!await io.isOriginalCurrent(original)) return false
  const edited = await io.editOriginal(original.chat_id, original.telegram_message_id, html, keyboard)
  if (!edited.ok) throw new NotificationRetryError(edited.description, edited.retryAfterSeconds)
  if (!await io.isOriginalCurrent(original)) {
    await io.queueOriginalCleanup(original)
    return false
  }
  const applied = ref.entityType === "request"
    ? await io.syncRequestKeyboard(ref.entityId, original.chat_id, original.telegram_message_id, keyboard)
    : keyboard
  return persistRefreshedOriginal(io, original, applied, change)
}

async function persistRefreshedOriginal(io: FollowUpIO, original: OriginalRow, keyboard: InlineKeyboardMarkup | null, change?: ChangeNote): Promise<boolean> {
  if (!await io.isOriginalCurrent(original)) {
    await io.queueOriginalCleanup(original)
    return false
  }
  await io.persistKeyboard(original.id, keyboard, change)
  return true
}

// A loud follow-up's reply reuses the original's own (scope, chatId,
// threadId) as its destination, so enqueueDelivery's (event_key,
// destination_key) upsert makes retrying the same eventKey idempotent — the
// second attempt lands on the same row and is ignored.
async function enqueueLoudReply(io: FollowUpIO, original: OriginalRow, eventKey: string, note: string, ref: NotificationEntityRef, attribution?: TelegramAttribution): Promise<void> {
  await io.enqueueDelivery({
    workspaceId: original.workspace_id,
    eventKey,
    eventType: null,
    scope: original.scope,
    routeId: original.route_id,
    recipientUserId: original.recipient_user_id,
    chatId: original.chat_id,
    threadId: original.thread_id,
    text: attribution ? appendAttributionFooter(note, attribution) : note,
    payload: { parentDeliveryId: original.id, ...(attribution ? { telegramActor: attribution } : {}) },
    parentDeliveryId: original.id,
    entityType: ref.entityType,
    entityId: ref.entityId,
  })
  await io.processDeliveriesForEvent(eventKey)
}

/** Durable follow-ups retain per-original progress and propagate failures to the outbox. */
export async function publishEntityFollowUp(
  input: NotificationEntityRef & { eventKey: string; note: string; loud: boolean; attribution?: TelegramAttribution },
  io: FollowUpIO = defaultFollowUpIO,
): Promise<void> {
  const originals = await io.fetchOriginals(input.entityType, input.entityId)
  const failures: unknown[] = []
  const change = {
    note: input.attribution ? `${input.note}<br>${renderTelegramAttribution(input.attribution)}` : input.note,
    at: new Date().toISOString(),
    eventKey: input.eventKey,
  }
  for (const original of originals) {
    try {
      const current = storedChange(original.payload)?.eventKey === input.eventKey
        ? await io.isOriginalCurrent(original) : await refreshOriginal(io, original, input, change)
      if (!current) continue
      if (input.loud && original.event_type !== null) await enqueueLoudReply(io, original, input.eventKey, input.note, input, input.attribution)
    } catch (error) {
      failures.push(error)
      logFollowUpFailure(`delivery ${original.id}`, input, error)
    }
  }
  throwFollowUpFailures(failures)
}

function throwFollowUpFailures(failures: unknown[]): void {
  if (failures.length === 0) return
  const seconds = failures.reduce<number>((delay, error) => Math.max(delay, error instanceof NotificationRetryError ? error.retryAfterSeconds ?? 0 : 0), 0)
  throw new NotificationRetryError(failures.map(error => error instanceof Error ? error.message : String(error)).join('; '), seconds || null)
}

/** Tombstone an original only after deletion or a successful safe replacement. */
export async function deleteEntityOriginals(
  input: NotificationEntityRef & { eventKey: string; attribution?: TelegramAttribution },
  io: FollowUpIO = defaultFollowUpIO,
): Promise<void> {
  const originals = await io.fetchOriginalsForCleanup(input.entityType, input.entityId)
  const failures: unknown[] = []
  for (const original of originals) {
    try {
      await deleteOriginal(io, original, input.attribution)
      await io.markDeleted(original.id, original.claim_token)
    } catch (error) {
      failures.push(error)
      logFollowUpFailure(`delete delivery ${original.id}`, input, error)
    }
  }
  throwFollowUpFailures(failures)
}

async function deleteOriginal(io: FollowUpIO, original: OriginalRow, attribution?: TelegramAttribution): Promise<void> {
  const result = await removeTelegramMessage(original.chat_id, original.telegram_message_id,
    appendAttributionFooter(renderDeletedOriginal(toRichHtml(original.text)), attribution ?? { source: "requester", action: "deleted" }),
    { deleteMessage: io.deleteOriginal, editMessage: io.editOriginal })
  if (!result.ok) throw new NotificationRetryError(result.description, result.retryAfterSeconds)
}

/**
 * Re-renders and re-keys every sent original for the entity without posting
 * a reply or replacing the attribution — used to correct a stale keyboard (e.g.
 * after an inline-action attempt found the transition no longer valid).
 */
export async function refreshEntityOriginals(
  input: NotificationEntityRef,
  io: FollowUpIO = defaultFollowUpIO,
): Promise<void> {
  try {
    const originals = await io.fetchOriginals(input.entityType, input.entityId)
    for (const original of originals) {
      try {
        await refreshOriginal(io, original, input)
      } catch (error) {
        logFollowUpFailure(`refresh delivery ${original.id}`, input, error)
      }
    }
  } catch (error) {
    logFollowUpFailure("refresh", input, error)
  }
}
