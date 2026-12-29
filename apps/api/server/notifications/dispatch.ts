import { queryRows } from "@moc/backend/database"
import {
  appendAttributionFooter,
  eventEntityType,
  isAnnouncementEvent,
  isLoudFollowUp,
  isNotificationEventKey,
  renderFollowUpNote,
  type AnnouncementEventKey,
  type FollowUpEventKey,
  type NotificationEventKey,
  type TelegramActor,
  type TelegramAttribution,
} from "@moc/notifications"
import { notificationEntityExists } from "./delivery-eligibility.js"
import { enqueueDelivery, processDeliveriesForEvent } from "./delivery-store.js"
import { buildTokens, renderEventText, toNoteTokens } from "./dispatch-tokens.js"
import { deleteEntityOriginals, publishEntityFollowUp } from "./follow-ups.js"
import { loadNotificationKeyboard } from "./notification-keyboard.js"
import {
  resolveDmRouteTarget,
  resolveOverrideTargets,
  type NotifyDestination,
  type RouteRow,
  type Target,
} from "./dispatch-targets.js"
import type { EventPayloadMap } from "./dispatch-payloads.js"

export type { NotifyDestination } from "./dispatch-targets.js"
export {
  deriveVenueBookingPhase,
  formatVenueBookingDuration,
  renderEventText,
  venueBookingSlotCount,
} from "./dispatch-tokens.js"
export { resolveDmRouteTarget, type DmRouteResolution } from "./dispatch-targets.js"
export type {
  BookingCreatedPayload,
  BookingRequesterMutationPayload,
  BookingStatusChangedPayload,
  EventPayloadMap,
  MeetingCreatedPayload,
  MeetingUpdatedPayload,
  RequestArchivedPayload,
  RequestCreatedPayload,
  RequestRequesterMutationPayload,
  RequestStatusChangedPayload,
  StreamCreatedPayload,
  StreamUpdatedPayload,
  VenueBookingCancelledPayload,
  VenueBookingCreatedPayload,
  VenueBookingRequesterMutationPayload,
} from "./dispatch-payloads.js"

/** Names, tracking codes and message text stay out of the logs; the record can be found from its ids. */
function payloadIds(payload: unknown): Record<string, string> {
  if (!payload || typeof payload !== "object") return {}
  return Object.fromEntries(Object.entries(payload).filter((entry): entry is [string, string] => entry[0].endsWith("Id") && typeof entry[1] === "string"))
}

async function logDeliveryFailure(args: {
  workspaceId: string
  eventType: NotificationEventKey
  routeId: string
  groupChatId: string
  threadId: number | null
  /** Set only for a route that targets a person's DM instead of a group. */
  userId?: string | null
  errorCode: number | null
  description: string
  payload: unknown
}): Promise<void> {
  const destination = args.userId
    ? `user ${args.userId}`
    : `${args.groupChatId}${args.threadId !== null ? `/${args.threadId}` : ""}`
  console.error(`Telegram notification failed (${args.eventType} → ${destination})`, {
    source: "notifications.dispatch",
    workspaceId: args.workspaceId,
    routeId: args.routeId,
    groupChatId: args.groupChatId || null,
    threadId: args.threadId,
    userId: args.userId ?? null,
    errorCode: args.errorCode,
    description: args.description,
    record: payloadIds(args.payload),
  })
}

export type DispatchOptions = {
  /** The actor snapshot from the original event, preserved across retries. */
  actor?: TelegramActor
  /**
   * Overrides the workspace's configured routing for this one event.
   *
   * A non-empty list REPLACES the notification_routes lookup — it does not
   * add to it — and works even when the workspace has no route configured
   * for this event at all. Omitted or empty falls back to the configured
   * routes, including the "no routes, send nothing" case.
   */
  destinations?: readonly NotifyDestination[]
  /** A durable source-event identity. Repeated dispatches reuse its deliveries. */
  eventKey?: string
  /**
   * The entity this event belongs to. Required for a follow-up event (it is
   * how dispatchEvent finds the announcement(s) to edit/reply to/delete) —
   * every outbox row already carries these, so the outbox always supplies
   * them. Announcement events use it only to stamp their own delivery rows.
   */
  entityType?: string
  entityId?: string
}

function fallbackEventKey<K extends NotificationEventKey>(eventType: K, payload: EventPayloadMap[K]): string {
  const p = payload as Record<string, string | null | undefined>
  const source = p.streamId ?? p.meetingId ?? p.requestId ?? p.trackingCode ?? p.linkUrl ?? p.title
  const status = p.status ?? ""
  return `${eventType}:${source ?? "unknown"}:${status}`
}

async function resolveAnnouncementTargets<K extends NotificationEventKey>(
  workspaceId: string,
  eventType: K,
  payload: EventPayloadMap[K],
  destinations: readonly NotifyDestination[] | undefined,
): Promise<Target[] | null> {
  if (destinations && destinations.length > 0) {
    const targets = await resolveOverrideTargets(workspaceId, destinations)
    // Every requested destination failed validation. Surface it: the caller
    // explicitly asked for delivery, so silence here would look like the
    // notification simply vanished.
    if (targets.length === 0) {
      await logDeliveryFailure({
        workspaceId,
        eventType,
        routeId: "",
        groupChatId: "",
        threadId: null,
        errorCode: null,
        description:
          "Notification destination override matched no active registered group or open topic in this workspace; nothing was sent.",
        payload,
      })
      return null
    }
    return targets
  }

  let data: RouteRow[]
  try {
    data = await queryRows<RouteRow>(
      `SELECT route.id, route.group_chat_id, route.thread_id, route.user_id,
         CASE WHEN groups.chat_id IS NULL THEN NULL
           ELSE jsonb_build_object('active', groups.active, 'removed_at', groups.removed_at) END AS telegram_groups,
         CASE WHEN target_user.id IS NULL THEN NULL
           ELSE jsonb_build_object('telegram_chat_id', target_user.telegram_chat_id) END AS users
       FROM public.notification_routes AS route
       LEFT JOIN public.telegram_groups AS groups
         ON groups.workspace_id = route.workspace_id AND groups.chat_id = route.group_chat_id
       LEFT JOIN public.workspace_users AS target_membership
         ON target_membership.workspace_id = route.workspace_id AND target_membership.user_id = route.user_id
       LEFT JOIN public.roles AS target_role ON target_role.id = target_membership.role_id AND target_role.can_read
       LEFT JOIN public.users AS target_user ON target_user.id = target_membership.user_id AND target_role.id IS NOT NULL
       WHERE route.workspace_id = $1 AND route.event_type = $2 AND route.enabled = true
         AND (route.group_chat_id IS NULL OR moc_private.notification_destination_is_current(
           route.workspace_id,'group',NULL,route.group_chat_id,route.thread_id,route.id))`,
      [workspaceId, eventType],
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await logDeliveryFailure({
      workspaceId,
      eventType,
      routeId: "",
      groupChatId: "",
      threadId: null,
      errorCode: null,
      description: `Route lookup failed: ${message}`,
      payload,
    })
    throw new Error(`Route lookup failed: ${message}`)
  }

  const targets: Target[] = []
  for (const r of data) {
    if (r.group_chat_id !== null) {
      const group = Array.isArray(r.telegram_groups) ? r.telegram_groups[0] : r.telegram_groups
      if (group?.active === true && !group.removed_at) {
        targets.push({ kind: "group", routeId: r.id, groupChatId: r.group_chat_id, threadId: r.thread_id })
      }
      continue
    }

    if (r.user_id !== null) {
      const user = Array.isArray(r.users) ? r.users[0] : r.users
      const resolution = resolveDmRouteTarget(r.id, r.user_id, user?.telegram_chat_id ?? null)
      if (resolution.kind === "skip_unlinked") {
        // The route is configured but the person has never linked
        // Telegram. Skip it, but say so — an admin who wired up a DM
        // route deserves to know it is silently delivering nothing,
        // same as an override that matches no valid destination.
        await logDeliveryFailure({
          workspaceId,
          eventType,
          routeId: r.id,
          groupChatId: "",
          threadId: null,
          userId: resolution.userId,
          errorCode: null,
          description: "Notification route targets a user who has not linked Telegram; nothing was sent for this route.",
          payload,
        })
        continue
      }
      targets.push(resolution.target)
    }
  }
  return targets
}

async function dispatchAnnouncement<K extends NotificationEventKey>(
  workspaceId: string,
  eventType: K,
  payload: EventPayloadMap[K],
  options: DispatchOptions,
): Promise<{ attempted: number; succeeded: number; failed: number }> {
  const entityType = options.entityType ?? eventEntityType(eventType)
  const record = payload as Record<string, unknown>
  const entityId = options.entityId ?? [record.requestId, record.streamId, record.meetingId, record.venueBookingId].find((value): value is string => typeof value === 'string')
  if (!await notificationEntityExists(workspaceId, entityType, entityId ?? null)) return { attempted: 0, succeeded: 0, failed: 0 }
  const targets = await resolveAnnouncementTargets(workspaceId, eventType, payload, options.destinations)
  if (!targets || targets.length === 0) return { attempted: 0, succeeded: 0, failed: 0 }

  // One template lookup per dispatch (shared across all targets), then
  // fall back to the hardcoded default when no custom row is set. An
  // override changes where a notification goes, never what it says.
  // Safe cast: dispatchEvent only reaches here after isAnnouncementEvent
  // has confirmed eventType is one of the five *.created keys.
  const message = await renderEventText(
    workspaceId,
    "group",
    eventType as AnnouncementEventKey,
    payload as EventPayloadMap[AnnouncementEventKey],
  )
  const actor = options.actor ?? { source: "unknown" }
  const text = appendAttributionFooter(message, { ...actor, action: "created" })
  const deliveryPayload = { ...payload, telegramActor: actor }
  const eventKey = options.eventKey ?? fallbackEventKey(eventType, payload)

  const keyboard = entityId ? await loadNotificationKeyboard(entityType, entityId) : null

  for (const target of targets) {
    if (target.kind === "group") {
      await enqueueDelivery({
        workspaceId,
        eventKey,
        eventType,
        scope: "group",
        routeId: target.routeId || null,
        chatId: target.groupChatId,
        threadId: target.threadId,
        text,
        payload: deliveryPayload,
        entityType,
        entityId,
        replyMarkup: keyboard,
      })
      continue
    }

    // A route-driven DM still renders the event's group-scope template
    // above (there is no per-event DM template — "dm" template scope is
    // reserved for assignment messages, a different MessageType). Only the
    // destination changes: no thread, and the delivery is scoped/attributed
    // to the recipient the same way an assignment DM is.
    await enqueueDelivery({
      workspaceId,
      eventKey,
      eventType,
      scope: "dm",
      routeId: target.routeId,
      recipientUserId: target.userId,
      chatId: target.chatId,
      threadId: null,
      text,
      payload: deliveryPayload,
      entityType,
      entityId,
      replyMarkup: keyboard,
    })
  }

  const result = await processDeliveriesForEvent(eventKey)
  return { attempted: result.attempted, succeeded: result.sent, failed: result.failed }
}

async function dispatchFollowUp<K extends NotificationEventKey>(
  workspaceId: string,
  eventType: K,
  payload: EventPayloadMap[K],
  options: DispatchOptions,
): Promise<{ attempted: number; succeeded: number; failed: number }> {
  const eventKey = options.eventKey ?? fallbackEventKey(eventType, payload)
  const entityType = options.entityType ?? eventEntityType(eventType)
  const entityId = options.entityId

  if (!entityId) {
    console.error("Follow-up event dispatched without an entityId; nothing to follow up", {
      source: "notifications.dispatch",
      eventType,
      eventKey,
    })
    return { attempted: 0, succeeded: 0, failed: 0 }
  }

  const ref = { entityType: entityType as never, entityId }
  const actor = options.actor ?? { source: "unknown" }

  if (eventType.endsWith(".requester_deleted")) {
    await deleteEntityOriginals({ ...ref, eventKey, attribution: { ...actor, action: "deleted" } })
    return { attempted: 1, succeeded: 1, failed: 0 }
  }

  const tokens = await buildTokens(workspaceId, eventType, payload)
  const note = renderFollowUpNote(eventType as FollowUpEventKey, toNoteTokens(tokens))
  const loud = isLoudFollowUp(eventType as FollowUpEventKey)
  const attribution: TelegramAttribution = { ...actor, action: eventType === "request.archived" ? "archived" : "updated" }
  await publishEntityFollowUp({ ...ref, eventKey, note, loud, attribution })
  return { attempted: 1, succeeded: 1, failed: 0 }
}

export async function dispatchEvent<K extends NotificationEventKey>(
  workspaceId: string,
  eventType: K,
  payload: EventPayloadMap[K],
  options: DispatchOptions = {},
): Promise<{ attempted: number; succeeded: number; failed: number }> {
  if (!isNotificationEventKey(eventType)) {
    return { attempted: 0, succeeded: 0, failed: 0 }
  }

  if (isAnnouncementEvent(eventType)) {
    return dispatchAnnouncement(workspaceId, eventType, payload, options)
  }

  return dispatchFollowUp(workspaceId, eventType, payload, options)
}
