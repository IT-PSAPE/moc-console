import { queryRows } from '@moc/backend/database'
import type { QueryResultRow } from 'pg'
import { appendAttributionFooter, renderDeletedOriginal, toRichHtml } from '@moc/notifications'
import { removeTelegramMessage } from '../telegram-message-removal.js'

export async function queueDeliveryCleanup(deliveryId: string, claimToken?: string): Promise<void> {
  await queryRows(`UPDATE public.notification_deliveries SET cancelled_at=coalesce(cancelled_at,now()),cleanup_pending=true,
    telegram_deleted_at=NULL,next_attempt_at=now(),claim_token=gen_random_uuid()
    WHERE id=$1 AND status='sent' AND telegram_message_id IS NOT NULL AND ($2::uuid IS NULL OR claim_token=$2::uuid) RETURNING id`,
    [deliveryId, claimToken ?? null])
}

/** A known late send stays durable until Telegram confirms removal or a safe replacement. */
export async function processDeliveryCleanup(limit = 100, eventKey?: string): Promise<void> {
  const rows = await queryRows<QueryResultRow & { id: string; chat_id: string; telegram_message_id: number; text: string; claim_token: string }>(
    `UPDATE public.notification_deliveries SET claim_token=gen_random_uuid(),last_attempt_at=now(),next_attempt_at=now()+interval '5 minutes'
     WHERE id IN (SELECT id FROM public.notification_deliveries
       WHERE status='sent' AND cleanup_pending AND telegram_deleted_at IS NULL AND next_attempt_at<=now()
         AND ($2::text IS NULL OR workspace_id=(SELECT workspace_id FROM public.notification_deliveries WHERE event_key=$2 LIMIT 1))
       ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED)
     RETURNING id,chat_id,telegram_message_id::double precision,text,claim_token`, [limit, eventKey ?? null],
  )
  for (const row of rows) {
    try {
      const result = await removeTelegramMessage(row.chat_id, row.telegram_message_id,
        appendAttributionFooter(renderDeletedOriginal(toRichHtml(row.text)), { source: 'unknown', action: 'deleted' }))
      if (result.ok) {
        await queryRows(`UPDATE public.notification_deliveries SET telegram_deleted_at=now(),cleanup_pending=false,last_error=NULL
          WHERE id=$1 AND claim_token=$2::uuid AND cleanup_pending RETURNING id`, [row.id, row.claim_token])
      } else {
        await queryRows(`UPDATE public.notification_deliveries SET last_error=$3,next_attempt_at=now()+($4::double precision*interval '1 second')
          WHERE id=$1 AND claim_token=$2::uuid AND cleanup_pending RETURNING id`, [row.id, row.claim_token, result.description, Math.max(120, result.retryAfterSeconds ?? 0)])
      }
    } catch (error) {
      console.error('Telegram delivery cleanup remains queued', { deliveryId: row.id, error })
    }
  }
}
