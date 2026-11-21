import { resumeReviewedEventDestinations } from "../../../notifications/destination-review.js"
import { announceStreamCreated, NotificationStateError } from "../../../notifications/created-announcement.js"
import { requireWorkspaceCreateOrEntityOwnership } from "../../../notifications/authorization.js"
import { DestinationInputError, parseNotificationDestinations } from "../../../notifications/destination-input.js"
import { allowAuthenticatedNotificationMutation } from "../../../notifications/mutation-rate-limit.js"
import { queryRows } from "@moc/backend/database"
import type { QueryResultRow } from "pg"
import { requireAuthenticatedUser, writeAuthServiceUnavailable } from "../../../auth-guard.js"
import { applyCors } from "../../../cors.js"
import { normaliseHeaders } from "../../../http.js"
import type { ApiRequest, ApiResponse } from "../../../http.js"
import { WorkspaceAccessError } from "../../../workspace-access.js"

type Body = { streamId?: string; destinations?: unknown }

export default async function handler(request: ApiRequest, response: ApiResponse) {
  if (applyCors(request, response)) return
  response.setHeader("Content-Type", "application/json")
  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed" })
    return
  }

  let userId: string
  try {
    userId = (await requireAuthenticatedUser(normaliseHeaders(request.headers))).userId
  } catch (error) {
    if (writeAuthServiceUnavailable(response, error)) return
    response.status(401).json({ error: "Unauthorized" })
    return
  }

  const body = (request.body ?? {}) as Body
  if (typeof body.streamId !== "string" || !body.streamId) {
    response.status(400).json({ error: "Missing streamId" })
    return
  }

  let data: (QueryResultRow & { id: string; workspace_id: string; title: string; scheduled_start_time: string | null; stream_url: string | null; created_by: string; creator_name: string | null }) | undefined
  try {
    ;[data] = await queryRows<QueryResultRow & { id: string; workspace_id: string; title: string; scheduled_start_time: string | null; stream_url: string | null; created_by: string; creator_name: string | null }>(
      `SELECT stream.id, stream.workspace_id, stream.title, stream.scheduled_start_time, stream.stream_url, stream.created_by,
         nullif(btrim(concat_ws(' ', creator.name, creator.surname)), '') AS creator_name
       FROM public.streams AS stream
       LEFT JOIN public.users AS creator ON creator.id = stream.created_by
       WHERE stream.id = $1 LIMIT 1`,
      [body.streamId],
    )
  } catch (error) {
    console.error("Stream notification lookup failed:", error)
    response.status(503).json({ error: "Stream lookup is temporarily unavailable" })
    return
  }
  if (!data) {
    response.status(404).json({ error: "Stream not found" })
    return
  }

  try {
    await requireWorkspaceCreateOrEntityOwnership(userId, data.workspace_id, data.created_by)
  } catch (error) {
    if (error instanceof WorkspaceAccessError) {
      response.status(403).json({ error: error.message })
      return
    }
    console.error("Stream notification authorization failed:", error)
    response.status(503).json({ error: "Workspace access check is temporarily unavailable" })
    return
  }

  if (!await allowAuthenticatedNotificationMutation(response, userId, data.workspace_id)) return

  let destinations: ReturnType<typeof parseNotificationDestinations> = undefined
  try {
    destinations = parseNotificationDestinations(body.destinations)
  } catch (error) {
    response.status(400).json({ error: error instanceof DestinationInputError ? error.message : "Invalid destinations" })
    return
  }

  let result
  try {
    if (destinations?.length) await resumeReviewedEventDestinations(userId, data.workspace_id, "stream", data.id, destinations)
    result = await announceStreamCreated({
      workspaceId: data.workspace_id,
      streamId: data.id,
      title: data.title,
      scheduledStartTime: data.scheduled_start_time,
      streamUrl: data.stream_url,
      telegramActor: { source: "member", name: data.creator_name },
      destinations,
    })
  } catch (error) {
    if (error instanceof NotificationStateError) {
      console.error("Stream notification state update failed:", error.cause)
      response.status(503).json({ error: "Stream notification state is temporarily unavailable" })
      return
    }
    throw error
  }
  response.status(200).json({ ok: true, ...result })
}
