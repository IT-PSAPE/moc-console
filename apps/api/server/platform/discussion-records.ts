import type { ActivityChange, DiscussionActor, DiscussionPage, ItemActivity, ItemComment, ItemKind } from "@moc/types/discussion"
import { encodeDiscussionCursor } from "./discussion-input.js"

type HistoryRow = {
  id: string
  workspace_id: string
  item_kind: ItemKind
  item_id: string
  actor_id: string | null
  actor_kind: DiscussionActor["kind"]
  actor_name: string | null
  current_actor_name: string | null
  actor_avatar_url: string | null
  created_at: string | Date
  cursor_created_at: string
}

export type ActivityRow = HistoryRow & {
  event_type: string
  changes: ActivityChange[]
  details: Record<string, unknown>
  operation_id: string | null
}
export type CommentRow = HistoryRow & { body: string; origin: string }

export const DISCUSSION_SELECT = `history.*,
  NULLIF(trim(concat_ws(' ', actor.name, actor.surname)), '') AS current_actor_name,
  actor.avatar_url AS actor_avatar_url,
  to_char(history.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at`
export const DISCUSSION_ACTOR_JOIN = "LEFT JOIN public.users AS actor ON actor.id = history.actor_id"
export const DISCUSSION_PAGE_SIZE = 30

// Aggregate before applying the history cursor. Untagged history keeps its
// original rows. A shared session ID never combines two different actors.
export const CHECKLIST_ACTIVITY_SOURCE = `(
    WITH source_rows AS (
      SELECT activity.*,CASE WHEN activity.actor_id IS NULL THEN 'name:'||coalesce(activity.actor_name,'') ELSE 'id:'||activity.actor_id::text END AS actor_key
      FROM public.item_activity AS activity
      WHERE activity.workspace_id=$1 AND activity.item_kind=$2 AND activity.item_id=$3
        AND activity.activity_session_id IS NOT NULL
    ), event_counts AS (
      SELECT workspace_id,item_kind,item_id,actor_id,actor_kind,actor_key,activity_session_id,event_type,count(*) AS count
      FROM source_rows GROUP BY workspace_id,item_kind,item_id,actor_id,actor_kind,actor_key,activity_session_id,event_type
    ), session_counts AS (
      SELECT workspace_id,item_kind,item_id,actor_id,actor_kind,actor_key,activity_session_id,
        jsonb_object_agg(event_type,count) AS counts
      FROM event_counts GROUP BY workspace_id,item_kind,item_id,actor_id,actor_kind,actor_key,activity_session_id
    ), sessions AS (
      SELECT md5(concat_ws(':',activity.activity_session_id::text,activity.actor_key,activity.actor_kind))::uuid AS id,
        activity.workspace_id,activity.item_kind,activity.item_id,
        activity.actor_id,activity.actor_kind,(array_agg(activity.actor_name ORDER BY activity.created_at DESC,activity.id DESC))[1] AS actor_name,
        'checklist_session'::text AS event_type,
        '[]'::jsonb AS changes,
        jsonb_build_object('counts',counts.counts,
          'events',jsonb_agg(jsonb_build_object('type',activity.event_type,'details',activity.details,'changes',activity.changes,
            'created_at',activity.created_at) ORDER BY activity.created_at,activity.id)) AS details,
        NULL::text AS operation_id,max(activity.created_at) AS created_at
      FROM source_rows activity
      JOIN session_counts counts ON counts.workspace_id=activity.workspace_id AND counts.item_kind=activity.item_kind
        AND counts.item_id=activity.item_id AND counts.actor_id IS NOT DISTINCT FROM activity.actor_id
        AND counts.actor_kind=activity.actor_kind AND counts.actor_key=activity.actor_key
        AND counts.activity_session_id=activity.activity_session_id
      GROUP BY activity.activity_session_id,activity.workspace_id,activity.item_kind,activity.item_id,activity.actor_id,
        activity.actor_kind,activity.actor_key,counts.counts
    ), combined AS (
      SELECT activity.id,activity.workspace_id,activity.item_kind,activity.item_id,activity.actor_id,activity.actor_kind,
        activity.actor_name,activity.event_type,activity.changes,activity.details,activity.operation_id,activity.created_at
      FROM public.item_activity AS activity
      WHERE activity.workspace_id=$1 AND activity.item_kind=$2 AND activity.item_id=$3
        AND activity.activity_session_id IS NULL
      UNION ALL
      SELECT * FROM sessions
    ) SELECT * FROM combined
  )`

// Existing booking records predate the audit trail. Include them in the same
// cursor window, unless the equipment already has the recorded booking link.
export const EQUIPMENT_ACTIVITY_SOURCE = `(
  SELECT id,workspace_id,item_kind,item_id,actor_id,actor_kind,actor_name,event_type,changes,details,operation_id,created_at
  FROM public.item_activity
  WHERE workspace_id=$1 AND item_kind=$2 AND item_id=$3
  UNION ALL
  SELECT booking.id,booking.workspace_id,'equipment'::text,$3::uuid,NULL::uuid,'unknown'::text,
    booking.booked_by,'booking_recorded'::text,'[]'::jsonb,
    jsonb_strip_nulls(jsonb_build_object('booking_id',booking.id,'label',booking.title,'status',booking.status,
      'checked_out_at',COALESCE(booking.actual_checked_out_at,booking.checked_out_at),
      'expected_return_at',booking.expected_return_at,'returned_at',booking.returned_at)),
    NULL::text,booking.created_at
  FROM public.bookings AS booking
  WHERE booking.workspace_id=$1
    AND EXISTS (SELECT 1 FROM public.booking_items AS item WHERE item.booking_id=booking.id AND item.equipment_id=$3)
    AND NOT EXISTS (
      SELECT 1 FROM public.item_activity AS recorded
      WHERE recorded.workspace_id=$1 AND recorded.item_kind=$2 AND recorded.item_id=$3
        AND recorded.event_type='equipment_added' AND recorded.details->>'booking_id'=booking.id::text
    )
)`

function discussionActor(row: HistoryRow): DiscussionActor {
  const labels: Record<DiscussionActor["kind"], string> = {
    member: "Unknown member", requester: "Requester", integration: "Integration", system: "System", unknown: "Unknown",
  }
  return {
    id: row.actor_id,
    kind: row.actor_kind,
    name: row.actor_name?.trim() || row.current_actor_name?.trim() || labels[row.actor_kind] || "Unknown",
    avatarUrl: row.actor_avatar_url,
  }
}

export function activityRecord(row: ActivityRow): ItemActivity {
  return {
    id: row.id, itemKind: row.item_kind, itemId: row.item_id, type: row.event_type,
    changes: row.changes, details: row.details, actor: discussionActor(row), operationId: row.operation_id,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  }
}

export function commentRecord(row: CommentRow): ItemComment {
  return {
    id: row.id, itemKind: row.item_kind, itemId: row.item_id, body: row.body, origin: row.origin,
    actor: discussionActor(row), createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  }
}

export function discussionPage<Row extends HistoryRow, Item>(rows: Row[], map: (row: Row) => Item): DiscussionPage<Item> {
  const visible = rows.slice(0, DISCUSSION_PAGE_SIZE)
  const last = visible.at(-1)
  return {
    items: visible.map(map),
    nextCursor: rows.length > DISCUSSION_PAGE_SIZE && last ? encodeDiscussionCursor({
      kind: last.item_kind, itemId: last.item_id, id: last.id, createdAt: last.cursor_created_at,
    }) : null,
  }
}
