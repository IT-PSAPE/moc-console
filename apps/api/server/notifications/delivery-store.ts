import { queryRows } from '@moc/backend/database'
import type { QueryResultRow } from 'pg'
import { sendTelegramRichMessage } from "../telegram.js"
import { appendAttributionFooter, isAnnouncementEvent, toRichHtml, type InlineKeyboardMarkup, type TelegramAttribution } from "@moc/notifications"
import { deliverScheduledMessage } from '../scheduled-messages/delivery.js'
import { scheduledRpc } from '../scheduled-messages/store.js'
import { loadNotificationKeyboard, syncRequestKeyboard } from './notification-keyboard.js'
import { deliveryIsEligible } from './delivery-eligibility.js'
import { processDeliveryCleanup, queueDeliveryCleanup } from './delivery-cleanup.js'
import { isUuid } from './signed-ingest.js'

const MAX_ATTEMPTS = 5
const CLAIM_TIMEOUT_MS = 5 * 60_000
const DELIVERY_RETRY_DELAY_MS = 2 * 60_000

type DeliveryRow = {
  id: string
  claim_token: string
  workspace_id: string
  event_key: string
  event_type: string | null
  scope: "group" | "dm"
  route_id: string | null
  recipient_user_id: string | null
  destination_key: string
  chat_id: string
  thread_id: string | number | null
  text: string
  payload: unknown
  attempt_count: number
  entity_type: string | null
  entity_id: string | null
  reply_markup: InlineKeyboardMarkup | null
  parent_delivery_id: string | null
  destination_origin: "route" | "explicit" | "direct" | "legacy_unknown"
  scheduled_operation: 'send' | 'resend' | 'edit' | 'expire' | 'delete' | null
}

export type DeliveryInput = {
  workspaceId: string
  eventKey: string
  eventType: string | null
  scope: "group" | "dm"
  routeId?: string | null
  recipientUserId?: string | null
  chatId: string
  threadId?: number | null
  text: string
  payload: unknown
  /** Set for an announcement delivery so a later follow-up can find its original. */
  entityType?: string | null
  entityId?: string | null
  /** The rendered inline keyboard, or null when the message has none. */
  replyMarkup?: InlineKeyboardMarkup | null
  /** Set for a loud follow-up's reply — the original delivery it replies to. */
  parentDeliveryId?: string | null
}

export type DeliveryRunResult = {
  attempted: number
  sent: number
  failed: number
  pendingRetry: number
}

function emptyResult(): DeliveryRunResult {
  return { attempted: 0, sent: 0, failed: 0, pendingRetry: 0 }
}

function destinationKey(scope: "group" | "dm", chatId: string, threadId: number | null): string {
  return `${scope}:${chatId}:${threadId ?? "main"}`
}

export function deliveryRetryAt(retryAfterSeconds: number | null, now = new Date()): string {
  const providerDelayMs = retryAfterSeconds !== null && Number.isFinite(retryAfterSeconds)
    ? Math.max(0, retryAfterSeconds * 1_000)
    : 0
  const delayMs = Math.max(DELIVERY_RETRY_DELAY_MS, providerDelayMs)
  return new Date(now.getTime() + delayMs).toISOString()
}

export async function enqueueDelivery(input: DeliveryInput): Promise<void> {
  const threadId = input.threadId ?? null
  await queryRows(
    `INSERT INTO public.notification_deliveries
      (workspace_id,event_key,event_type,scope,route_id,recipient_user_id,destination_key,chat_id,thread_id,text,payload,entity_type,entity_id,reply_markup,parent_delivery_id,destination_origin)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14::jsonb,$15,$16) ON CONFLICT (event_key,destination_key) DO NOTHING`,
    [input.workspaceId,input.eventKey,input.eventType,input.scope,input.routeId??null,input.recipientUserId??null,destinationKey(input.scope,input.chatId,threadId),input.chatId,threadId,input.text,JSON.stringify(input.payload),input.entityType??null,input.entityId??null,input.replyMarkup===null||input.replyMarkup===undefined?null:JSON.stringify(input.replyMarkup),input.parentDeliveryId??null,input.routeId ? "route" : input.scope === "group" ? "explicit" : "direct"],
  )
}

async function releaseExpiredClaims(): Promise<void> {
  await scheduledRpc('recover_scheduled_deliveries')
  await queryRows("UPDATE public.notification_deliveries SET status='pending' WHERE status='processing' AND scheduled_operation IS NULL AND last_attempt_at < now() - ($1::bigint * interval '1 millisecond')",[CLAIM_TIMEOUT_MS])
}

async function claimDelivery(id: string): Promise<DeliveryRow | null> {
  const [row] = await queryRows<QueryResultRow & DeliveryRow>(
    `UPDATE public.notification_deliveries SET status='processing',last_attempt_at=now(),claim_token=gen_random_uuid() WHERE id=$1 AND status='pending' AND next_attempt_at<=now() AND destination_origin<>'legacy_unknown'
     RETURNING id,claim_token,workspace_id,event_key,event_type,scope,route_id,recipient_user_id,destination_key,chat_id,thread_id::text AS thread_id,text,payload,attempt_count,entity_type,entity_id,reply_markup,parent_delivery_id,destination_origin,scheduled_operation`,[id],
  )
  return row ?? null
}

// A loud follow-up's reply carries parent_delivery_id — look up that
// original's telegram_message_id so the reply actually threads under it.
// Best-effort: if the parent has vanished or was never sent, the reply still
// goes out, just without reply_parameters.
async function replyToMessageId(parentDeliveryId: string | null): Promise<number | null> {
  if (!parentDeliveryId) return null
  const [row] = await queryRows<QueryResultRow & { telegram_message_id: number | null }>(
    `SELECT telegram_message_id::double precision AS telegram_message_id
     FROM public.notification_deliveries WHERE id=$1 AND telegram_message_id BETWEEN 1 AND 9007199254740991`, [parentDeliveryId],
  )
  return typeof row?.telegram_message_id === 'number' ? row.telegram_message_id : null
}

function renderDeliveryHtml(row: DeliveryRow): string {
  const html = toRichHtml(row.text)
  const hasSnapshot = row.payload !== null && typeof row.payload === "object" && "telegramActor" in row.payload
  if (hasSnapshot) return html
  let action: TelegramAttribution["action"] = "sent"
  if (row.event_key.startsWith("assignment.")) action = "assigned"
  else if (row.event_type && isAnnouncementEvent(row.event_type)) action = "created"
  else if (row.parent_delivery_id) action = "updated"
  return appendAttributionFooter(html, { action, source: "unknown" })
}

function requestDeliveryId(row: DeliveryRow): string | null {
  if (row.entity_type === 'request' && row.parent_delivery_id === null) return row.entity_id
  if (row.scope !== 'dm' || !row.event_key.startsWith('assignment.request:') || !row.payload || typeof row.payload !== 'object') return null
  return 'parentId' in row.payload && isUuid(row.payload.parentId) ? row.payload.parentId : null
}

function deliveryThreadId(value: DeliveryRow['thread_id']): number | null | undefined {
  if (value === null) return null
  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  return typeof parsed === 'number' && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

async function sendClaimedDelivery(candidate: DeliveryRow): Promise<DeliveryRunResult> {
  const result = emptyResult()
  result.attempted = 1
  const threadId = deliveryThreadId(candidate.thread_id)
  if (threadId === undefined) {
    const failed = await queryRows("UPDATE public.notification_deliveries SET status='failed',last_error='Invalid Telegram topic identifier' WHERE id=$1 AND claim_token=$2::uuid AND status='processing' RETURNING id", [candidate.id,candidate.claim_token])
    result.failed = failed.length
    return result
  }
  const row = { ...candidate, thread_id: threadId }
  if (row.scheduled_operation) return deliverScheduledMessage({...row,scheduled_operation:row.scheduled_operation})
  if (!await deliveryIsEligible(row)) {
    await queryRows("UPDATE public.notification_deliveries SET status='failed',cancelled_at=coalesce(cancelled_at,now()),last_error='Destination or entity unavailable' WHERE id=$1 AND claim_token=$2::uuid AND status='processing' RETURNING id", [row.id, row.claim_token])
    return result
  }
  const requestId = requestDeliveryId(row)
  const keyboard = requestId ? await loadNotificationKeyboard('request', requestId) : row.reply_markup
  const send = await sendTelegramRichMessage(row.chat_id, renderDeliveryHtml(row), {
    threadId: row.thread_id,
    replyMarkup: keyboard,
    replyToMessageId: await replyToMessageId(row.parent_delivery_id),
  })
  if (send.ok) {
    const messageId = send.result?.message_id ?? null
    if (messageId === null) {
      const quarantined = await queryRows("UPDATE public.notification_deliveries SET status='failed',attempt_count=$3,sent_at=now(),cleanup_pending=false,last_error='Telegram accepted without a message ID; verify Telegram before reconciliation' WHERE id=$1 AND claim_token=$2::uuid AND (status='processing' OR status='failed') RETURNING id", [row.id,row.claim_token,row.attempt_count+1])
      result.failed = quarantined.length
      return result
    }
    const updated = await queryRows("UPDATE public.notification_deliveries SET status='sent',attempt_count=$2,sent_at=now(),telegram_message_id=$3,last_error=NULL,reply_markup=$4::jsonb,cleanup_pending=cancelled_at IS NOT NULL AND $3::bigint IS NOT NULL,next_attempt_at=now() WHERE id=$1 AND claim_token=$5::uuid AND (status='processing' OR (status='failed' AND (cancelled_at IS NOT NULL OR destination_origin='legacy_unknown'))) RETURNING id",[row.id,row.attempt_count+1,messageId,keyboard ? JSON.stringify(keyboard) : null,row.claim_token])
    if (updated.length === 0 || !await deliveryIsEligible(row)) {
      if (updated.length === 0) await recordLateSend(row, messageId)
      else await queueDeliveryCleanup(row.id, row.claim_token)
      await processDeliveryCleanup(100, row.event_key)
      return result
    }
    if (requestId && messageId !== null && updated.length > 0) {
      // A status change while Telegram was sending could not see this row yet.
      try {
        const applied = await syncRequestKeyboard(requestId, row.chat_id, messageId, keyboard)
        if (JSON.stringify(applied) !== JSON.stringify(keyboard)) {
          await queryRows("UPDATE public.notification_deliveries SET reply_markup=$2::jsonb WHERE id=$1 AND claim_token=$3::uuid AND status='sent' RETURNING id", [row.id, applied ? JSON.stringify(applied) : null,row.claim_token])
        }
      } catch (error) {
        console.warn('Could not refresh a sent request keyboard', { deliveryId: row.id, error })
      }
    }
    result.sent = updated.length
    return result
  }

  const nextAttempt = row.attempt_count + 1
  const terminal = nextAttempt >= MAX_ATTEMPTS
  const updated = await queryRows("UPDATE public.notification_deliveries SET status=$2,attempt_count=$3,next_attempt_at=$4,last_error=$5 WHERE id=$1 AND status='processing' AND claim_token=$6::uuid RETURNING id",[row.id,terminal?'failed':'pending',nextAttempt,terminal?new Date().toISOString():deliveryRetryAt(send.retryAfterSeconds),send.description.slice(0,2_000),row.claim_token])
  result.failed = updated.length
  if (!terminal) result.pendingRetry = updated.length
  return result
}

async function recordLateSend(row: DeliveryRow, messageId: number): Promise<void> {
  await queryRows(`INSERT INTO public.notification_deliveries
    (workspace_id,event_key,event_type,scope,recipient_user_id,destination_key,chat_id,thread_id,text,payload,entity_type,entity_id,status,telegram_message_id,cancelled_at,cleanup_pending)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,'sent',$13,now(),true) ON CONFLICT (event_key,destination_key) DO NOTHING`,
    [row.workspace_id,`cleanup:${row.id}:${messageId}`,row.event_type,row.scope,row.recipient_user_id,row.destination_key,row.chat_id,row.thread_id,row.text,JSON.stringify(row.payload),row.entity_type,row.entity_id,messageId])
}

function mergeResult(total: DeliveryRunResult, next: DeliveryRunResult): void {
  total.attempted += next.attempted
  total.sent += next.sent
  total.failed += next.failed
  total.pendingRetry += next.pendingRetry
}

async function processRows(rows: { id: string }[]): Promise<DeliveryRunResult> {
  const total = emptyResult()
  for (const row of rows) {
    const claimed = await claimDelivery(row.id)
    if (!claimed) continue
    mergeResult(total, await sendClaimedDelivery(claimed))
  }
  return total
}

export async function processDeliveriesForEvent(eventKey: string): Promise<DeliveryRunResult> {
  await releaseExpiredClaims()
  await processDeliveryCleanup(100, eventKey)
  const rows = await queryRows<QueryResultRow & { id: string }>("SELECT id FROM public.notification_deliveries WHERE event_key=$1 AND status='pending' AND next_attempt_at<=now()",[eventKey])
  return processRows(rows)
}

export async function processPendingDeliveries(limit = 100): Promise<DeliveryRunResult> {
  await releaseExpiredClaims()
  await processDeliveryCleanup()
  const rows = await queryRows<QueryResultRow & { id: string }>(
    `SELECT id FROM public.notification_deliveries WHERE status='pending' AND next_attempt_at<=now()
     ORDER BY created_at LIMIT $1`,[limit],
  )
  return processRows(rows)
}
