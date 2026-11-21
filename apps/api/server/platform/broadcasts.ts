import { throwObservedDeleteConflict } from "./observed-delete.js"
import type { PlatformOperation } from "./context.js"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { objectInput, optionalStringField, stringField, timestampField, uuidField } from "./input.js"
import { withEntityCreationReceipt } from "./entity-creation-receipt.js"
import { assertWorkspace, fail, readKind, readPlaylist } from "./broadcast-input.js"
import { BROADCAST_FIELDS, BROADCAST_WITH_ITEMS, loadBroadcast, loadItems, loadPublicBroadcast, mapBroadcast, type BroadcastRow, type BroadcastRecordRow } from "./broadcast-records.js"
import { conflict, insertItems, reconcileItems, resolvePlaylist } from "./broadcast-playlist.js"

export const operations: Record<string, PlatformOperation> = {
  list: {
    permission: "can_read",
    async run(context) {
      const result = await context.db.query<BroadcastRecordRow>(`SELECT ${BROADCAST_WITH_ITEMS} FROM public.broadcasts WHERE workspace_id = $1 ORDER BY updated_at DESC`, [context.workspaceId])
      return result.rows.map((row) => mapBroadcast(row, row.items))
    },
  },
  getById: {
    permission: "can_read",
    async run(context, value) {
      const input = objectInput(value, ["id"])
      return await loadBroadcast(context, uuidField(input, "id"), context.workspaceId)
    },
  },
  getPublicById: {
    permission: "public",
    async run(context, value) {
      const input = objectInput(value, ["id"])
      return await loadPublicBroadcast(context, "id", uuidField(input, "id"))
    },
  },
  getPublicBySlug: {
    permission: "public",
    async run(context, value) {
      const input = objectInput(value, ["slug"])
      return await loadPublicBroadcast(context, "slug", stringField(input, "slug"))
    },
  },
  create: {
    permission: "can_create",
    async run(context, value) {
      const input = objectInput(value, ["id", "workspaceId", "title", "description", "kind", "slug", "items", "playlist"])
      assertWorkspace(input, context)
      const id = uuidField(input, "id")
      const title = stringField(input, "title").trim()
      const description = optionalStringField(input, "description")?.trim() ?? ""
      const slug = stringField(input, "slug").trim()
      const kind = readKind(input.kind)
      const playlist = readPlaylist(input)
      if (!title || !slug) fail("Broadcast title and slug are required")
      async function create(): Promise<Broadcast> {
        const items = await resolvePlaylist(context, kind, playlist)
        await context.db.query(
          `INSERT INTO public.broadcasts (id, workspace_id, created_by, title, description, slug, kind) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [id, context.workspaceId, context.userId, title, description, slug, kind],
        )
        await insertItems(context, id, items)
        await context.db.query("SELECT public.record_broadcast_revision($1, 'changed')", [id])
        const saved = await loadBroadcast(context, id, context.workspaceId)
        if (!saved) fail("The broadcast could not be loaded after creation", 500, "internal_error")
        return saved
      }
      async function read(): Promise<Broadcast | null> { return loadBroadcast(context, id, context.workspaceId) }
      return withEntityCreationReceipt(context, { kind: "broadcast", id }, create, read)
    },
  },
  update: {
    permission: "can_update",
    async run(context, value) {
      const input = objectInput(value, ["id", "workspaceId", "expectedUpdatedAt", "title", "description", "kind", "items", "playlist"])
      assertWorkspace(input, context)
      const id = uuidField(input, "id")
      const expectedUpdatedAt = timestampField(input, "expectedUpdatedAt")
      const currentResult = await context.db.query<BroadcastRow & { version_matches: boolean }>(
        `SELECT ${BROADCAST_FIELDS}, updated_at=$3::timestamptz AS version_matches
         FROM public.broadcasts WHERE id = $1 AND workspace_id = $2 FOR UPDATE`,
        [id, context.workspaceId, expectedUpdatedAt],
      )
      const current = currentResult.rows[0]
      if (!current) fail("Broadcast not found", 404, "not_found")
      if (!current.version_matches) conflict("This broadcast changed after you opened it. Reload and try again.")
      if (readKind(input.kind) !== current.kind) fail("A broadcast's media kind cannot be changed")
      const title = stringField(input, "title").trim()
      const description = optionalStringField(input, "description")?.trim() ?? ""
      const playlist = readPlaylist(input)
      if (!title) fail("Broadcast title is required")
      const currentItems = await loadItems(context, id)
      const items = await resolvePlaylist(context, current.kind, playlist, currentItems)
      await reconcileItems(context, id, currentItems, items)
      await context.db.query("UPDATE public.broadcasts SET title = $3, description = $4 WHERE id = $1 AND workspace_id = $2 AND updated_at=$5::timestamptz", [id, context.workspaceId, title, description, expectedUpdatedAt])
      await context.db.query("SELECT public.record_broadcast_revision($1, 'changed')", [id])
      const saved = await loadBroadcast(context, id, context.workspaceId)
      if (!saved) fail("The broadcast could not be loaded after update", 500, "internal_error")
      return saved
    },
  },
  delete: {
    permission: "can_delete",
    async run(context, value) {
      const input = objectInput(value, ["id", "workspaceId", "expectedUpdatedAt"])
      assertWorkspace(input, context)
      const id = uuidField(input, "id")
      const expectedUpdatedAt = timestampField(input, "expectedUpdatedAt")
      const result = await context.db.query<{ kind: BroadcastRow["kind"]; storage_paths: string[] }>(
        `DELETE FROM public.broadcasts AS broadcast WHERE id=$1 AND workspace_id=$2 AND updated_at=$3::timestamptz
         RETURNING kind, ARRAY(SELECT storage_path FROM public.broadcast_items WHERE broadcast_id=broadcast.id ORDER BY sort_order) AS storage_paths`,
        [id, context.workspaceId, expectedUpdatedAt],
      )
      const broadcast = result.rows[0]
      if (!broadcast) await throwObservedDeleteConflict(context, "broadcasts", id, "broadcast")
      await context.db.query("SELECT public.record_broadcast_revision($1, 'deleted')", [id])
      return { storagePaths: broadcast.storage_paths, kind: broadcast.kind, cleanupQueued: true }
    },
  },
}
