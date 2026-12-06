import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { withActor } from "@moc/backend/database"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { createBroadcastsClient, type BroadcastPlaylistInput } from "../../../../../packages/sdk/src/broadcasts"
import { createMocTransport } from "../../../../../packages/sdk/src/transport"
import { createPlatformHandler } from "../../../../../apps/api/server/platform/handler"
import { operations } from "../../../../../apps/api/server/platform/broadcasts"
import { requireWorkspacePermission } from "../../../../../apps/api/server/workspace-access"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const target = databaseUrl ? new URL(databaseUrl) : null
const isLocal = target && ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname)
const suite = isLocal ? describe : describe.skip
const pool = isLocal ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const foreignWorkspaceId = randomUUID()
const users = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
const roleId = randomUUID()
const viewerRoleId = randomUUID()
const deleterRoleId = randomUUID()
const ids: string[] = []

function clientFor(userId: string): ReturnType<typeof createBroadcastsClient> {
  const handler = createPlatformHandler({ broadcasts: operations }, {
    authenticate: async () => ({ userId, email: null }), authorize: requireWorkspacePermission,
    isAllowedOrigin: () => true, withActor,
  })
  async function fetchApi(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response> {
    const request = new Request(input, init)
    let status = 200
    let body: unknown
    const headers = new Headers()
    const response = {
      status(code: number) { status = code; return response },
      json(value: unknown) { body = value },
      setHeader(name: string, value: string | string[]) { headers.set(name, Array.isArray(value) ? value.join(", ") : value) },
    }
    await handler({ method: request.method, headers: Object.fromEntries(request.headers.entries()), query: { capability: "broadcasts" }, body: JSON.parse(await request.text()) }, response)
    return new Response(JSON.stringify(body), { status, headers })
  }
  return createBroadcastsClient(createMocTransport("http://broadcast.test", { fetchImpl: fetchApi }))
}

const client = clientFor(users[0])
const secondEditor = clientFor(users[1])
const viewer = clientFor(users[2])
const deleter = clientFor(users[3])

async function draft(ownerId = users[0]): Promise<Parameters<typeof client.create>[0]> {
  const id = randomUUID()
  ids.push(id)
  const path = `${workspaceId}/${ownerId}/${id}.mp3`
  await pool!.query(`INSERT INTO moc_private.storage_objects (bucket,object_path,owner_user_id,workspace_id,purpose,byte_size,content_type,sha256)
    VALUES ('broadcast-media',$1,$2,$3,'broadcast-audio',100,'audio/mpeg',repeat('a',64))`, [path, ownerId, workspaceId])
  return { id, workspaceId, title: "Broadcast SDK", description: "Exact versions", slug: `sdk-${id}`, kind: "audio", items: [
    { id: null, title: "Opening track", sortOrder: 0, storageBucket: "broadcast-media", storagePath: path, publicUrl: "ignored", mimeType: "audio/mpeg", fileSizeBytes: 100, durationSeconds: 10, createdAt: null },
  ] }
}

function updateInput(broadcast: Broadcast, overrides: Partial<BroadcastPlaylistInput> = {}): BroadcastPlaylistInput {
  return { id: broadcast.id, workspaceId: broadcast.workspaceId, expectedUpdatedAt: broadcast.updatedAt, title: broadcast.title,
    description: broadcast.description, kind: broadcast.kind, items: broadcast.items.map(({ id, title, sortOrder, storageBucket, storagePath, publicUrl, mimeType, fileSizeBytes, durationSeconds, createdAt }) => ({
      id, title, sortOrder, storageBucket, storagePath, publicUrl, mimeType, fileSizeBytes, durationSeconds, createdAt,
    })), ...overrides }
}

suite("Broadcast SDK through the real API and PostgreSQL authorization", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl
    for (const id of [workspaceId, foreignWorkspaceId]) await pool!.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [id, `broadcast-sdk-${id}`])
    await pool!.query(`INSERT INTO public.roles (id,name,can_read,can_create,can_update,can_delete) VALUES ($1,$2,true,true,true,true),($3,$4,true,false,false,false)`, [roleId, `broadcast-editor-${roleId}`, viewerRoleId, `broadcast-viewer-${viewerRoleId}`])
    await pool!.query(`INSERT INTO public.roles (id,name,can_read,can_delete) VALUES ($1,$2,true,true)`, [deleterRoleId, `broadcast-deleter-${deleterRoleId}`])
    const memberships = [roleId, roleId, viewerRoleId, deleterRoleId]
    for (const [index, userId] of users.entries()) {
      await pool!.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Broadcast SDK\',$2)', [userId, `${userId}@example.test`])
      await pool!.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Broadcast','SDK',$2)", [userId, `${userId}@example.test`])
      await pool!.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3)", [workspaceId, userId, memberships[index]])
    }
    await pool!.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3)", [foreignWorkspaceId, users[0], roleId])
  })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])", [[workspaceId, foreignWorkspaceId]])
    await pool.query("DELETE FROM public.broadcast_revisions WHERE broadcast_id=ANY($1::uuid[])", [ids])
    await pool.query("DELETE FROM public.broadcast_revision_counters WHERE broadcast_id=ANY($1::uuid[])", [ids])
    await pool.query("DELETE FROM moc_private.storage_objects WHERE owner_user_id=ANY($1::uuid[])", [users])
    await pool.query("DELETE FROM moc_private.broadcast_media_cleanup WHERE workspace_id=ANY($1::uuid[])", [[workspaceId, foreignWorkspaceId]])
    await pool.query("DELETE FROM moc_private.broadcast_media_cleanup WHERE workspace_id=$1", [workspaceId])
    await pool.query("DELETE FROM moc_private.storage_objects WHERE workspace_id=$1", [workspaceId])
    await pool.query("DELETE FROM moc_private.storage_uploads WHERE workspace_id=$1", [workspaceId])
    await pool.query("DELETE FROM public.broadcast_revisions WHERE broadcast_id=ANY($1::uuid[])", [ids])
    await pool.query("DELETE FROM public.broadcast_revision_counters WHERE broadcast_id=ANY($1::uuid[])", [ids])
    await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [users])
    await pool.query("DELETE FROM public.roles WHERE id=ANY($1::uuid[])", [[roleId, viewerRoleId, deleterRoleId]])
    await pool.end()
  })

  test("all authenticated and public projections retain exact versions and playlist metadata", async () => {
    const created = await client.create(await draft())
    expect(created.createdAt).toMatch(/\.\d{6}Z$/)
    expect(created.updatedAt).toMatch(/\.\d{6}Z$/)
    expect(created.items[0].createdAt).toMatch(/\.\d{6}Z$/)
    expect(created.items[0].publicUrl).toContain("/api/storage/broadcast-media/")
    const [listed, privateRead, publicId, publicSlug] = await Promise.all([
      client.list(workspaceId), client.getById(created.id, workspaceId), client.getPublicById(created.id), client.getPublicBySlug(created.slug),
    ])
    expect(listed.find(row => row.id === created.id)).toEqual(created)
    expect(privateRead).toEqual(created)
    for (const result of [publicId, publicSlug]) expect(result).toEqual({ ...created, revision: "1" })
  })

  test("a compact title-only save records only the title change and keeps the media attached", async () => {
    const created = await client.create(await draft())
    const updated = await secondEditor.update(updateInput(created, { title: "Renamed broadcast" }), { compactPlaylist: true })

    expect(updated.items).toEqual(created.items)
    expect(updated.updatedAt > created.updatedAt).toBe(true)
    expect(await client.getPublicBySlug(created.slug)).toEqual({ ...updated, revision: "2" })
    const { rows } = await pool!.query(`SELECT event_type,actor_kind,actor_name,changes FROM public.item_activity
      WHERE item_kind='broadcast' AND item_id=$1 AND actor_id=$2`, [created.id, users[1]])
    expect(rows).toEqual([{ event_type: "updated", actor_kind: "member", actor_name: "Broadcast SDK",
      changes: [{ field: "title", before: created.title, after: updated.title }] }])
    expect((await pool!.query("SELECT object_path FROM moc_private.broadcast_media_cleanup WHERE object_path=$1", [created.items[0].storagePath])).rows).toEqual([])
  })

  test("reconciles removing, shifting and adding media while retaining unaffected row identity", async () => {
    const input = await draft()
    const retained = (await draft()).items[0]
    input.items.push({ ...retained, title: "Retained", sortOrder: 1 })
    const created = await client.create(input)
    const [removed, kept] = created.items
    const add = (await draft(users[1])).items[0]
    const [, keptInput] = updateInput(created).items
    const updated = await secondEditor.update(updateInput(created, { items: [{ ...keptInput, sortOrder: 0 }, { ...add, title: "Added", sortOrder: 1 }] }))

    expect(updated.items).toMatchObject([{ ...kept, sortOrder: 0 }, { title: "Added", storagePath: add.storagePath, sortOrder: 1 }])
    expect(updated.items[1].id).not.toBe(removed.id)
    expect(await client.getPublicById(created.id)).toEqual({ ...updated, revision: "2" })
    const { rows } = await pool!.query(`SELECT event_type,details->>'child_id' AS child_id,changes FROM public.item_activity
      WHERE item_kind='broadcast' AND item_id=$1 AND actor_id=$2 ORDER BY event_type`, [created.id, users[1]])
    expect(rows).toMatchObject([
      { event_type: "media_added", child_id: updated.items[1].id },
      { event_type: "media_removed", child_id: removed.id },
      { event_type: "media_updated", child_id: kept.id, changes: [{ field: "sort_order", before: 1, after: 0 }] },
    ])
    const cleanup = await pool!.query("SELECT object_path FROM moc_private.broadcast_media_cleanup WHERE object_path=ANY($1::text[])",
      [[removed.storagePath, kept.storagePath, add.storagePath]])
    expect(cleanup.rows).toEqual([{ object_path: removed.storagePath }])
  })

  test("commits a 130-item compact playlist with canonical metadata and lets another editor reorder it", async () => {
    const id = randomUUID()
    ids.push(id)
    const uploads = Array.from({ length: 130 }, () => randomUUID())
    const pathPrefix = `moc-uploads/${workspaceId}/${users[0]}/broadcast-media/`
    const namePrefix = "楽曲".repeat(50)
    await pool!.query(`INSERT INTO moc_private.storage_uploads (
      id, owner_user_id, workspace_id, purpose, bucket, object_path, staging_prefix, file_name, expected_size, content_type,
      expected_chunks, status, expires_at
    ) SELECT id, $2, $3, 'broadcast-audio', 'broadcast-media', $4 || id || '.mp3', 'broadcast-media/.staging/' || id,
      $5 || position || '.mp3', 4096, 'audio/mpeg', 1, 'complete', now() + interval '1 hour'
      FROM unnest($1::uuid[]) WITH ORDINALITY AS upload(id, position)`, [uploads, users[0], workspaceId, pathPrefix, namePrefix])
    await pool!.query(`INSERT INTO moc_private.storage_objects (
      bucket, object_path, owner_user_id, workspace_id, purpose, byte_size, content_type, sha256, upload_id
    ) SELECT bucket, object_path, owner_user_id, workspace_id, purpose, expected_size, content_type, repeat('a',64), id
      FROM moc_private.storage_uploads WHERE id=ANY($1::uuid[])`, [uploads])

    const input = {
      id, workspaceId, slug: `playlist-${id}`, title: "Large playlist", description: "", kind: "audio" as const,
      items: uploads.map((uploadId, sortOrder) => ({
        id: null, uploadId, sortOrder, title: `${namePrefix}${sortOrder + 1}.mp3`, storageBucket: "broadcast-media",
        storagePath: `${pathPrefix}${uploadId}.mp3`, publicUrl: `/api/storage/broadcast-media/${pathPrefix}${uploadId}.mp3`,
        mimeType: "audio/mpeg", fileSizeBytes: 4096, durationSeconds: sortOrder + 1, createdAt: null,
      })),
    }
    await expect(client.create(input)).rejects.toMatchObject({ status: 413 })
    await expect(secondEditor.create(input, { compactPlaylist: true })).rejects.toMatchObject({ status: 409, code: "upload_unavailable" })
    const created = await client.create(input, { compactPlaylist: true })
    expect(created.items).toHaveLength(130)
    expect(created.items.map((item) => item.title)).toEqual(input.items.map((item) => item.title))
    expect(created.items[0]).toMatchObject({ mimeType: "audio/mpeg", fileSizeBytes: 4096, durationSeconds: 1, storagePath: input.items[0].storagePath })

    const reverse = updateInput(created)
    reverse.items.reverse()
    const updated = await secondEditor.update(reverse, { compactPlaylist: true })
    expect(updated.items).toEqual(created.items.toReversed().map((item, sortOrder) => ({ ...item, sortOrder })))
    expect(await client.getPublicBySlug(created.slug)).toEqual({ ...updated, revision: "2" })
    const { rows } = await pool!.query(`SELECT event_type,details->>'child_id' AS child_id,changes FROM public.item_activity
      WHERE item_kind='broadcast' AND item_id=$1 AND actor_id=$2`, [id, users[1]])
    expect(rows).toHaveLength(uploads.length)
    expect(rows).toEqual(expect.arrayContaining(created.items.map((item) => ({ event_type: "media_updated", child_id: item.id,
      changes: [{ field: "sort_order", before: item.sortOrder, after: uploads.length - 1 - item.sortOrder }] }))))
  }, 15_000)

  test("rejects a stale version within the same millisecond before replacing its playlist", async () => {
    const created = await client.create(await draft())
    const stale = created.updatedAt.replace(/\d{3}Z$/, created.updatedAt.endsWith("000Z") ? "001Z" : "000Z")
    expect(Date.parse(stale)).toBe(Date.parse(created.updatedAt))
    await expect(client.update(updateInput(created, { expectedUpdatedAt: stale, title: "Stale", items: [] }))).rejects.toMatchObject({ status: 409, code: "conflict" })
    expect(await client.getById(created.id, workspaceId)).toEqual(created)
    expect((await pool!.query("SELECT revision FROM public.broadcast_revision_counters WHERE broadcast_id=$1", [created.id])).rows).toEqual([{ revision: "1" }])
  })

  test("allows exactly one competing administrator to save the same version", async () => {
    const created = await client.create(await draft())
    const results = await Promise.allSettled([
      client.update(updateInput(created, { title: "First edit" })), secondEditor.update(updateInput(created, { description: "Second edit" })),
    ])
    const successes = results.filter(result => result.status === "fulfilled")
    const failures = results.filter(result => result.status === "rejected")
    expect(successes).toHaveLength(1)
    expect(failures).toHaveLength(1)
    expect(failures[0].reason).toMatchObject({ status: 409, code: "conflict" })
    expect(await client.getById(created.id, workspaceId)).toEqual(successes[0].value)
    expect(successes[0].value.updatedAt > created.updatedAt).toBe(true)
  })

  test("playlist-only writes advance the version twice within one transaction", async () => {
    const input = await draft()
    input.items.push({ ...input.items[0], title: "Second track", sortOrder: 1 })
    const created = await client.create(input)
    const [first, second] = await withActor({ userId: users[0], workspaceId, role: "moc_app" }, async (db) => {
      const context = { db, userId: users[0], workspaceId }
      const firstItems = updateInput(created).items.reverse().map((item, sortOrder) => ({ ...item, sortOrder }))
      const first = await operations.update.run(context, updateInput(created, { items: firstItems })) as Broadcast
      const secondItems = updateInput(first).items.reverse().map((item, sortOrder) => ({ ...item, sortOrder }))
      const second = await operations.update.run(context, updateInput(first, { items: secondItems })) as Broadcast
      return [first, second]
    })
    expect(first.updatedAt > created.updatedAt).toBe(true)
    expect(second.updatedAt > first.updatedAt).toBe(true)
    expect(first.items.map(item => item.id)).toEqual(created.items.map(item => item.id).reverse())
    expect(second.items).toEqual(created.items)
    expect(await client.getById(created.id, workspaceId)).toEqual(second)
    const deletion = { id: created.id, workspaceId, expectedUpdatedAt: created.updatedAt }
    const path = created.items[0].storagePath
    const readCleanup = () => pool!.query('SELECT * FROM moc_private.broadcast_media_cleanup WHERE object_path=$1', [path])
    const cleanupBeforeDelete = await readCleanup()
    await expect(deleter.update(updateInput(second))).rejects.toMatchObject({ status: 403, code: "forbidden" })
    await expect(deleter.delete(deletion)).rejects.toMatchObject({ status: 409, code: "stale_delete" })
    expect(await client.getById(created.id, workspaceId)).toEqual(second)
    const revisions = await pool!.query("SELECT revision FROM public.broadcast_revision_counters WHERE broadcast_id=$1", [created.id])
    expect(revisions.rows).toEqual([{ revision: "3" }])
    expect((await readCleanup()).rows).toEqual(cleanupBeforeDelete.rows)
    expect(await deleter.delete({ ...deletion, expectedUpdatedAt: second.updatedAt })).toMatchObject({ cleanupQueued: true, storagePaths: [path, path] })
    expect((await readCleanup()).rowCount).toBe(1)
  })

  test("concurrent create retries reuse the entity, playlist IDs, and original revision", async () => {
    const input = await draft()
    const [created, replayed] = await Promise.all([client.create(input), client.create(input)])
    expect(replayed).toEqual(created)
    const rows = await pool!.query(`SELECT (SELECT count(*) FROM public.broadcasts WHERE id=$1) AS entities,
      (SELECT count(*) FROM public.broadcast_items WHERE broadcast_id=$1) AS items,
      (SELECT count(*) FROM moc_private.entity_creation_receipts WHERE entity_id=$1) AS receipts,
      (SELECT count(*) FROM public.broadcast_revisions WHERE broadcast_id=$1) AS revisions`, [input.id])
    expect(rows.rows[0]).toEqual({ entities: "1", items: "1", receipts: "1", revisions: "1" })
    const updated = await secondEditor.update(updateInput(created, { title: "Canonical later edit" }))
    expect(await client.create({ ...input, title: "Changed retry", items: input.items.map(item => ({ ...item, title: "Changed retry track" })) })).toEqual(updated)
    await expect(secondEditor.create(input)).rejects.toMatchObject({ status: 409, code: "conflict" })
  })

  test("deleted creation receipts prevent resurrection and remain workspace scoped", async () => {
    const input = await draft()
    const created = await client.create(input)
    await secondEditor.delete({ id: created.id, workspaceId, expectedUpdatedAt: created.updatedAt })
    await expect(client.create(input)).rejects.toMatchObject({ status: 409, code: "creation_removed" })
    expect(await client.getById(created.id, workspaceId)).toBeNull()
    expect((await pool!.query("SELECT count(*) FROM public.broadcast_items WHERE broadcast_id=$1", [input.id])).rows[0].count).toBe("0")
  })

  test("keeps read-only and foreign-workspace callers outside mutation boundaries", async () => {
    const input = await draft()
    const created = await client.create(input)
    expect(await viewer.getById(created.id, workspaceId)).toEqual(created)
    await expect(viewer.update(updateInput(created))).rejects.toMatchObject({ status: 403, code: "forbidden" })
    await expect(viewer.delete({ id: created.id, workspaceId, expectedUpdatedAt: created.updatedAt })).rejects.toMatchObject({ status: 403, code: "forbidden" })
    await expect(viewer.create(input)).rejects.toMatchObject({ status: 403, code: "forbidden" })
    expect(await client.getById(created.id, foreignWorkspaceId)).toBeNull()
    await expect(client.update(updateInput(created, { workspaceId: foreignWorkspaceId }))).rejects.toMatchObject({ status: 404, code: "not_found" })
    await expect(client.delete({ id: created.id, workspaceId: foreignWorkspaceId, expectedUpdatedAt: created.updatedAt })).rejects.toMatchObject({ status: 404, code: "not_found" })
    await expect(secondEditor.getById(created.id, foreignWorkspaceId)).rejects.toMatchObject({ status: 403, code: "forbidden" })
    expect(await client.getById(created.id, workspaceId)).toEqual(created)
  })
})
