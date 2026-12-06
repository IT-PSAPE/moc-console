import { assertIntegrationGeneration, captureIntegrationGeneration } from "@moc/backend/integrations/connection-generation"
import { fetchYouTubePlaylists, hydrateYouTubeBroadcasts } from "../streams/youtube-canonical.js"
import { objectInput, uuidField } from "./input.js"
import type { PlatformOperation } from "./context.js"

const hydrate: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  const input = objectInput(value, ["ids", "generation"])
  if (!Array.isArray(input.ids) || input.ids.length > 50 || input.ids.some((id) => typeof id !== "string" || !id || id.length > 255)) throw new Error("Invalid broadcast IDs")
  const permission = await context.db.query<{ allowed: boolean }>("SELECT moc_private.current_user_can($1,'can_create') AS allowed", [context.workspaceId])
  if (!permission.rows[0]?.allowed) throw Object.assign(new Error("Creating streams is required to reveal encoder setup"), { status: 403 })
  const generation = input.generation === undefined ? await captureIntegrationGeneration("youtube", context.workspaceId, context.db) : uuidField(input, "generation")
  // Avoid retaining a lifecycle share lock during provider I/O. The final
  // assertion still owns the transaction before any result can be published.
  const result = await hydrateYouTubeBroadcasts(input.ids as string[], context.workspaceId, generation)
  await assertIntegrationGeneration("youtube", context.workspaceId, generation, context.db)
  return result
} }
const playlists: PlatformOperation = { permission: "can_read", run: async (context, value) => {
  const input = objectInput(value, ["generation"])
  const generation = input.generation === undefined ? await captureIntegrationGeneration("youtube", context.workspaceId, context.db) : uuidField(input, "generation")
  const result = await fetchYouTubePlaylists(context.workspaceId, generation)
  await assertIntegrationGeneration("youtube", context.workspaceId, generation, context.db)
  return result
} }
export const youtubeDetailsOperations = { hydrateYouTubeBroadcasts: hydrate, listYouTubePlaylists: playlists }
