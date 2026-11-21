import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest"
import { withActor } from "@moc/backend/database"
import type { Broadcast, PublicBroadcast } from "@moc/types/broadcast/broadcast"
import { processBroadcastMediaCleanup } from "@moc/backend/storage/broadcast-media-cleanup"
import { operations } from "../../../../apps/api/server/platform/broadcasts"
import { beginActor } from "../../../apps/api/server/platform/membership-integrity-fixture"
import {
  cleanup, createBroadcast, createInput, deleteBroadcast, enabled, otherAdminId, ownerId,
  pool, queued, registerMedia, reset, setup, store, teardown, uploadVideoAsset, workspaceId,
} from "./broadcast-cleanup.fixture"

const suite = enabled ? describe : describe.skip

suite("Broadcast media cleanup against PostgreSQL and fake S3", () => {
  beforeAll(setup)
  beforeEach(reset)
  afterEach(cleanup)
  afterAll(teardown)

  test("an authorized second administrator durably deletes uploader media without gaining private-object access", async () => {
    const path = await registerMedia()
    const broadcast = await createBroadcast(path)
    await expect(withActor({ userId: otherAdminId, workspaceId, role: "moc_app" }, async db => {
      await db.query("SELECT moc_private.queue_owned_broadcast_media_cleanup($1,$2::text[])", [workspaceId, [path]])
    })).rejects.toMatchObject({ code: "P0002" })
    const privateRows = await withActor({ userId: otherAdminId, workspaceId, role: "moc_app" }, async db =>
      db.query("SELECT object_path FROM moc_private.storage_objects WHERE object_path=$1", [path]))
    expect(privateRows.rows).toEqual([])
    expect(await deleteBroadcast(broadcast.id)).toMatchObject({ cleanupQueued: true })
    expect(await queued(path)).toMatchObject([{ owner_user_id: ownerId, workspace_id: workspaceId }])
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 1, deferred: 0 })
    expect(store.objects.has(`broadcast-media/${path}`)).toBe(false)
    expect(await queued(path)).toEqual([])
  })

  test("shared media survives the first Broadcast deletion and is reclaimed once after its final reference", async () => {
    const path = await registerMedia()
    const first = await createBroadcast(path)
    const second = await createBroadcast(path)
    await deleteBroadcast(first.id)
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 0, deferred: 0 })
    expect(store.objects.has(`broadcast-media/${path}`)).toBe(true)
    expect(await queued(path)).toEqual([])
    await deleteBroadcast(second.id)
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 1, deferred: 0 })
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 0, deferred: 0 })
    expect(store.events).toEqual([`delete:broadcast-media/${path}`])
  })

  test("two cleanup workers cannot lease or delete the same due object twice", async () => {
    const path = await registerMedia("2020-01-01T00:00:00Z")
    await Promise.all([processBroadcastMediaCleanup(1), processBroadcastMediaCleanup(1)])
    expect(store.events).toEqual([`delete:broadcast-media/${path}`])
    expect(await queued(path)).toEqual([])
  })

  test("partial byte deletion preserves a retry job and backoff after attachable metadata has been removed", async () => {
    const path = await registerMedia()
    await deleteBroadcast((await createBroadcast(path)).id)
    store.failObjectDeletion = true
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 0, deferred: 1 })
    expect((await pool!.query("SELECT 1 FROM moc_private.storage_objects WHERE object_path=$1", [path])).rows).toEqual([])
    expect(await queued(path)).toMatchObject([{ attempt: 1, lease_token: null, last_error: "object_cleanup_failed" }])
    expect(store.objects.has(`broadcast-media/${path}`)).toBe(true)
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 0, deferred: 0 })
    await pool!.query("UPDATE moc_private.broadcast_media_cleanup SET next_attempt_at=now()-interval '1 second' WHERE object_path=$1", [path])
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 1, deferred: 0 })
    expect(await queued(path)).toEqual([])
    expect(store.objects.size).toBe(0)
  })

  test.each(["workspace", "owner", "purpose"] as const)("a mismatched %s cleanup receipt cannot delete another private object", async field => {
    const path = await registerMedia()
    await pool!.query(`INSERT INTO moc_private.broadcast_media_cleanup (bucket,object_path,workspace_id,owner_user_id,purpose)
      VALUES ('broadcast-media',$1,$2,$3,$4)`, [path, field === "workspace" ? randomUUID() : workspaceId,
      field === "owner" ? randomUUID() : ownerId, field === "purpose" ? "broadcast-video" : "broadcast-audio"])
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 0, deferred: 0 })
    expect(store.objects.has(`broadcast-media/${path}`)).toBe(true)
    expect(store.events).toEqual([])
    expect((await pool!.query("SELECT 1 FROM moc_private.storage_objects WHERE object_path=$1", [path])).rows).toHaveLength(1)
  })

  test("unattached upload retention uses its upload expiry and never expires an attached or legacy object", async () => {
    const future = await registerMedia("2035-01-01T00:00:00.123456Z")
    const expired = await registerMedia("2020-01-01T00:00:00Z")
    const attached = await registerMedia("2020-01-01T00:00:00Z")
    const legacy = await registerMedia()
    await createBroadcast(attached)
    const deadlines = await pool!.query(`SELECT job.next_attempt_at=upload.expires_at AS exact
      FROM moc_private.broadcast_media_cleanup job JOIN moc_private.storage_objects object USING(bucket,object_path)
      JOIN moc_private.storage_uploads upload ON upload.id=object.upload_id WHERE job.object_path=$1`, [future])
    expect(deadlines.rows).toEqual([{ exact: true }])
    expect(await queued(legacy)).toEqual([])
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 1, deferred: 0 })
    expect(store.objects.has(`broadcast-media/${expired}`)).toBe(false)
    for (const path of [future, attached, legacy]) expect(store.objects.has(`broadcast-media/${path}`)).toBe(true)
    expect(await queued(attached)).toEqual([])
  })

  test("cleanup waits for an in-flight attachment and observes its newly committed reference", async () => {
    const path = await registerMedia("2020-01-01T00:00:00Z")
    const held = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const attaching = withActor({ userId: ownerId, workspaceId, role: "moc_app" }, async db => {
      await operations.create.run({ db, userId: ownerId, workspaceId }, createInput(path))
      held.resolve()
      await release.promise
    })
    await held.promise
    const cleaning = processBroadcastMediaCleanup()
    try {
      await expect.poll(async () => (await pool!.query("SELECT 1 FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%FROM moc_private.storage_objects%FOR UPDATE%'")).rows.length).toBeGreaterThan(0)
    } finally { release.resolve() }
    await attaching
    expect(await cleaning).toEqual({ removed: 0, deferred: 0 })
    expect(store.objects.has(`broadcast-media/${path}`)).toBe(true)
  })

  test("owner removal and cleanup acquire object and queue locks in a compatible order", async () => {
    const path = await registerMedia("2020-01-01T00:00:00Z")
    const actor = await beginActor(pool!, ownerId, workspaceId)
    await actor.client.query("SELECT object_path FROM moc_private.storage_objects WHERE object_path=$1 FOR UPDATE", [path])
    const cleaning = processBroadcastMediaCleanup()
    try {
      await expect.poll(async () => (await pool!.query("SELECT 1 FROM pg_stat_activity WHERE $1::int=ANY(pg_blocking_pids(pid))", [actor.pid])).rows.length).toBeGreaterThan(0)
      await actor.client.query("SELECT moc_private.queue_owned_broadcast_media_cleanup($1,$2::text[])", [workspaceId, [path]])
      await actor.client.query("DELETE FROM moc_private.storage_objects WHERE object_path=$1", [path])
      await actor.client.query("COMMIT")
    } finally { await actor.client.query("ROLLBACK"); actor.client.release() }
    expect(await cleaning).toEqual({ removed: 1, deferred: 0 })
    expect(store.objects.size).toBe(0)
  })

  test("attaches authored captions to video, preserves them for older writes, and reclaims only detached files", async () => {
    const video = await uploadVideoAsset(ownerId, "broadcast-video", "Fixture media bytes")
    const captions = await uploadVideoAsset(ownerId, "broadcast-captions", "WEBVTT\n\n00:00.000 --> 00:01.000\nFirst cue")
    const replacement = await uploadVideoAsset(otherAdminId, "broadcast-captions", "WEBVTT\n\n00:00.000 --> 00:01.000\nReplacement cue")
    const base = { ...createInput(video.path), kind: "video", items: undefined }
    const playlist = [{ uploadId: video.id, durationSeconds: 1, captionUploadId: captions.id }]
    const created = await withActor({ userId: ownerId, workspaceId, role: "moc_app" }, async (db) =>
      operations.create.run({ db, userId: ownerId, workspaceId }, { ...base, playlist }) as Promise<Broadcast>)
    const [item] = created.items
    expect(item.captions?.storagePath).toBe(captions.path)
    const update = (current: Broadcast, changes: Record<string, unknown>) => withActor({ userId: otherAdminId, workspaceId, role: "moc_app" }, async (db) =>
      operations.update.run({ db, userId: otherAdminId, workspaceId }, {
        id: current.id, workspaceId, kind: "video", title: current.title, description: "", expectedUpdatedAt: current.updatedAt, ...changes,
      }) as Promise<Broadcast>)
    await expect(update(created, { playlist: [{ itemId: item.id, captionUploadId: captions.id }] })).rejects.toMatchObject({ code: "upload_unavailable" })
    const legacyItem: Partial<Broadcast["items"][number]> = { ...item }
    delete legacyItem.captions
    delete legacyItem.broadcastId
    const videoQueue = await queued(video.path)
    const originalCaptionQueue = await queued(captions.path)
    const retained = await update(created, { items: [legacyItem] })
    expect(retained.items[0]).toEqual(item)
    expect(await queued(video.path)).toEqual(videoQueue)
    expect(await queued(captions.path)).toEqual(originalCaptionQueue)
    await expect(withActor({ userId: ownerId, workspaceId, role: "moc_app" }, (db) =>
      db.query("SELECT moc_private.queue_owned_broadcast_media_cleanup($1,$2::text[])", [workspaceId, [captions.path]])))
      .rejects.toMatchObject({ code: "23514" })
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 0, deferred: 0 })

    const replaced = await update(retained, { playlist: [{ itemId: item.id, captionUploadId: replacement.id }] })
    const published = await withActor({ userId: null, workspaceId: null, role: "moc_public" }, async (db) =>
      operations.getPublicBySlug.run({ db, userId: "", workspaceId: "" }, { slug: created.slug }) as Promise<PublicBroadcast>)
    expect(published.revision).toBe("3")
    expect(published.items[0]).toMatchObject({ id: item.id, storagePath: video.path, captions: { storagePath: replacement.path } })
    expect(await queued(video.path)).toEqual(videoQueue)
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 1, deferred: 0 })
    expect(store.objects.has(`broadcast-media/${captions.path}`)).toBe(false)
    expect(store.objects.has(`broadcast-media/${replacement.path}`)).toBe(true)

    const withoutCaptions = await update(replaced, { playlist: [{ itemId: item.id, captionUploadId: null }] })
    expect(withoutCaptions.items[0].captions).toBeUndefined()
    expect(withoutCaptions.items[0].id).toBe(item.id)
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 1, deferred: 0 })
    expect(store.objects.has(`broadcast-media/${video.path}`)).toBe(true)
    const { rows } = await pool!.query(`SELECT event_type,actor_kind,details->>'child_id' AS child_id,changes FROM public.item_activity
      WHERE item_kind='broadcast' AND item_id=$1 AND actor_id=$2 ORDER BY operation_id::bigint`, [created.id, otherAdminId])
    expect(rows).toEqual([
      { event_type: "media_updated", actor_kind: "member", child_id: item.id, changes: [{ field: "captions", before: "Attached", after: "Replaced" }] },
      { event_type: "media_updated", actor_kind: "member", child_id: item.id, changes: [{ field: "captions", before: "Attached", after: "Absent" }] },
    ])
  }, 15_000)
})
