import { queryRows, withActor } from '@moc/backend/database'
import type { QueryResultRow } from 'pg'
import type { PlatformContext } from '../platform/context.js'
import { objectInput, stringField, uuidField, PlatformInputError } from '../platform/input.js'
import { DestinationInputError, parseNotificationDestinations } from './destination-input.js'
import { decodeDestinationReviewCursor, encodeDestinationReviewCursor } from './destination-review-cursor.js'
import { processDeliveriesForEvent } from './delivery-store.js'
import type { NotifyDestination } from './dispatch-targets.js'

type ReviewRow = QueryResultRow & {
  id: string; event_type: string | null; entity_type: string | null; entity_id: string | null; title: string
  group_chat_id: string; thread_id: number | null; destination_label: string; reason: string; created_at: string
  attempt_count: number; can_resume: boolean; blocked_reason: string | null; already_sent: boolean
}
type ReviewReceipt = { id: string; eventKey: string; status: string; shouldDispatch: boolean }
type ReviewResult = { id: string; status: 'pending' | 'sent' | 'failed' }

function publicResult(id: string, status: string): ReviewResult {
  return { id, status: status === 'sent' ? 'sent' : status === 'failed' ? 'failed' : 'pending' }
}

export async function listDestinationReviews(context: PlatformContext, input: unknown): Promise<unknown> {
  const value = objectInput(input ?? {}, ['cursor'])
  const cursor = decodeDestinationReviewCursor(value.cursor, context.workspaceId)
  const rows = await queryRows<ReviewRow>(
    'SELECT * FROM public.list_notification_destination_reviews($1::uuid,$2::uuid,$3::timestamptz,$4::uuid)',
    [context.userId, context.workspaceId, cursor?.createdAt ?? null, cursor?.id ?? null], context.db,
  )
  const page = rows.slice(0, 50)
  const last = page.at(-1)
  return {
    items: page.map(row => ({ id: row.id, eventType: row.event_type, entityType: row.entity_type, entityId: row.entity_id,
      title: row.title, groupChatId: row.group_chat_id, threadId: row.thread_id, destinationLabel: row.destination_label,
      reason: row.reason, createdAt: row.created_at, attemptCount: row.attempt_count, canResume: row.can_resume,
      blockedReason: row.blocked_reason, alreadySent: row.already_sent })),
    nextCursor: rows.length > 50 && last ? encodeDestinationReviewCursor({ workspaceId: context.workspaceId, createdAt: last.created_at, id: last.id }) : null,
  }
}

export async function resumeDestinationReview(context: PlatformContext, input: unknown): Promise<ReviewReceipt> {
  const record = objectInput(input, ['deliveryId', 'groupChatId', 'threadId'])
  let destination: NotifyDestination
  try { destination = parseNotificationDestinations([{ groupChatId: stringField(record, 'groupChatId'), threadId: record.threadId }])![0]! }
  catch (error) {
    if (error instanceof DestinationInputError) throw new PlatformInputError(error.message)
    throw error
  }
  const [row] = await queryRows<QueryResultRow & { result: ReviewReceipt }>(
    'SELECT public.resume_notification_destination_review($1::uuid,$2::uuid,$3::uuid,$4::text,$5::bigint) AS result',
    [context.userId, context.workspaceId, uuidField(record, 'deliveryId'), destination.groupChatId, destination.threadId], context.db,
  )
  if (!row?.result) throw new Error('Could not resume notification review')
  return row.result
}

export async function completeDestinationReview(context: Pick<PlatformContext, 'userId' | 'workspaceId'>, value: unknown): Promise<ReviewResult> {
  const receipt = value as ReviewReceipt
  if (receipt.shouldDispatch) {
    try { await processDeliveriesForEvent(receipt.eventKey) }
    catch (error) { console.warn('Reviewed notification remains durably queued', { deliveryId: receipt.id, error }) }
  }
  try {
    const [row] = await queryRows<QueryResultRow & { status: string }>('SELECT status FROM public.notification_deliveries WHERE id=$1 AND workspace_id=$2', [receipt.id, context.workspaceId])
    return publicResult(receipt.id, row?.status ?? receipt.status)
  } catch { return publicResult(receipt.id, receipt.status) }
}

/** An existing explicit creation request may approve only its matching held targets. */
export async function resumeReviewedEventDestinations(actor: string, workspace: string, entityType: 'stream' | 'meeting', entityId: string, destinations: readonly NotifyDestination[]): Promise<void> {
  for (const destination of destinations) {
    const rows = await queryRows<QueryResultRow & { id: string }>(
      `SELECT id FROM public.notification_deliveries WHERE workspace_id=$1 AND entity_type=$2 AND entity_id=$3
       AND destination_origin='legacy_unknown' AND destination_review_reason IS NOT NULL AND scheduled_operation IS NULL
       AND chat_id=$4 AND thread_id IS NOT DISTINCT FROM $5::bigint`, [workspace, entityType, entityId, destination.groupChatId, destination.threadId],
    )
    for (const row of rows) {
      const result = await withActor({ userId: actor, workspaceId: workspace, role: 'moc_app' }, async db => {
        const [data] = await queryRows<QueryResultRow & { result: ReviewReceipt }>(
          'SELECT public.resume_explicit_notification_destination($1::uuid,$2::uuid,$3::uuid,$4::text,$5::bigint) AS result',
          [actor, workspace, row.id, destination.groupChatId, destination.threadId], db,
        )
        return data?.result
      })
      if (result) await completeDestinationReview({ userId: actor, workspaceId: workspace }, result)
    }
  }
}
