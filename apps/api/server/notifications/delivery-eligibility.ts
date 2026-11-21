import { queryRows } from '@moc/backend/database'
import type { QueryResultRow } from 'pg'

export type DeliveryEligibility = {
  id?: string
  workspace_id: string
  scope: 'group' | 'dm'
  recipient_user_id: string | null
  chat_id: string
  thread_id: number | null
  route_id: string | null
  entity_type: string | null
  entity_id: string | null
  event_key: string
  payload: unknown
}

export function deliveryEntity(row: DeliveryEligibility): { type: string | null; id: string | null } {
  if (row.entity_type && row.entity_id) return { type: row.entity_type, id: row.entity_id }
  if (row.payload && typeof row.payload === 'object' && 'parentId' in row.payload && typeof row.payload.parentId === 'string') {
    if (row.event_key.startsWith('assignment.request:')) return { type: 'request', id: row.payload.parentId }
    if (row.event_key.startsWith('assignment.checklist_item:')) return { type: 'checklist_item', id: row.payload.parentId }
  }
  return { type: null, id: null }
}

export async function notificationEntityExists(workspaceId: string, entityType: string | null, entityId: string | null): Promise<boolean> {
  if (!entityType || !entityId) return true
  const [row] = await queryRows<QueryResultRow & { available: boolean }>(
    'SELECT moc_private.notification_entity_exists($1::uuid,$2::text,$3::uuid) AS available', [workspaceId, entityType, entityId],
  )
  return row?.available === true
}

type DestinationEligibility = Pick<DeliveryEligibility, 'id' | 'workspace_id' | 'scope' | 'recipient_user_id' | 'chat_id' | 'thread_id' | 'route_id'>

/** Stored destinations are snapshots, never authority to send private content. */
export async function notificationDestinationIsCurrent(row: DestinationEligibility): Promise<boolean> {
  const [destination] = await queryRows<QueryResultRow & { available: boolean }>(
    `SELECT moc_private.notification_destination_is_current($1::uuid,$2::text,$3::uuid,$4::text,$5::bigint,$6::uuid)
      AND NOT EXISTS(SELECT 1 FROM public.notification_deliveries WHERE id=$7::uuid AND (cancelled_at IS NOT NULL OR destination_origin='legacy_unknown')) AS available`,
    [row.workspace_id,row.scope,row.recipient_user_id,row.chat_id,row.thread_id,row.route_id,row.id ?? null],
  )
  return destination?.available === true
}

export async function deliveryIsEligible(row: DeliveryEligibility): Promise<boolean> {
  if (!await notificationDestinationIsCurrent(row)) return false
  const entity = deliveryEntity(row)
  return notificationEntityExists(row.workspace_id, entity.type, entity.id)
}
