import { randomUUID } from "node:crypto"
import { Pool, type PoolClient } from "pg"
import { CompleteMultipartUploadCommand, S3Client } from "@aws-sdk/client-s3"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"
import * as database from "../../../../packages/backend/src/database"
import type { DatabaseActor } from "../../../../packages/backend/src/database"
import { PostgresUploadRepository } from "../../../../packages/backend/src/storage/postgres-upload-repository"
import { StorageUploadService, type UploadManifest, type StoredChunk } from "../../../../packages/backend/src/storage/upload-service"
import { cleanupExpiredUploads, cleanupOrphanStagingObjects, processUploadJobs } from "../../../../packages/backend/src/storage/finalize-worker"
import { S3UploadObjectStore, startMultipart } from "../../../../packages/backend/src/storage/s3"
import { operations } from "../../../../apps/api/server/platform/users"
import { createMembershipFixture } from "../../../apps/api/server/platform/membership-integrity-fixture"
import { MemoryS3 } from "./memory-s3.fixture"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const target = databaseUrl ? new URL(databaseUrl) : null
const host = target?.searchParams.get("host") ?? target?.hostname ?? ""
const isLocal = host.startsWith("/") || ["127.0.0.1", "localhost", "[::1]"].includes(host)
const suite = databaseUrl && isLocal ? describe : describe.skip
const pool = databaseUrl && isLocal ? new Pool({ connectionString: databaseUrl }) : null
const withActor = database.withActor
const ownerId = randomUUID()
const uploadIds: string[] = []
const body = new Uint8Array([1, 2, 3, 4])
let store: MemoryS3
let workspace: { workspaceId: string; users: string[] }

async function createUpload(queued = false, expired = false): Promise<UploadManifest> {
  const manifest = await withActor({ userId: ownerId, workspaceId: null, role: "moc_app" }, async (db) => {
    const service = new StorageUploadService(new PostgresUploadRepository(db), new S3UploadObjectStore())
    const upload = await service.create({ ownerUserId: ownerId, purpose: "avatar", size: body.byteLength, contentType: "image/png", fileName: "face.png" })
    uploadIds.push(upload.id)
    await service.putChunk(ownerId, upload.id, 0, body, "image/png")
    if (queued) await service.finalize(ownerId, upload.id)
    return upload
  })
  for (const [key, value] of store.objects) {
    if (key.startsWith(manifest.stagingPrefix)) value.lastModified = new Date(Date.now() - 7_200_000)
  }
  if (expired) await pool!.query("UPDATE moc_private.storage_uploads SET expires_at=now()-interval '1 day' WHERE id=$1", [manifest.id])
  if (queued) await pool!.query("UPDATE moc_private.storage_finalize_jobs SET next_attempt_at=now()-interval '1 day' WHERE upload_id=$1", [manifest.id])
  return manifest
}

async function changeUploaderRole(name: "admin" | "editor" | "viewer"): Promise<void> {
  const { workspaceId, users: [manager, uploader] } = workspace
  const { rows: [role] } = await pool!.query<{ id: string }>("SELECT id FROM public.roles WHERE name=$1", [name])
  await withActor({ userId: manager, workspaceId, role: "moc_app" }, async (db) => {
    await operations.assignRole.run({ db, userId: manager, workspaceId }, { userId: uploader, roleId: role.id })
  })
}

async function asUploader<T>(work: (service: StorageUploadService, userId: string, db: PoolClient) => Promise<T>): Promise<T> {
  const { workspaceId, users: [, userId] } = workspace
  return withActor({ userId, workspaceId, role: "moc_app" }, async (db) => {
    return work(new StorageUploadService(new PostgresUploadRepository(db), new S3UploadObjectStore()), userId, db)
  })
}

async function createWorkspaceUpload(purpose: "quote-image" | "broadcast-audio", stage = true): Promise<UploadManifest> {
  return asUploader(async (service, ownerUserId) => {
    const contentType = purpose === "quote-image" ? "image/png" : "audio/mpeg"
    const upload = await service.create({ ownerUserId, workspaceId: workspace.workspaceId, purpose, size: body.byteLength, contentType, fileName: "media" })
    uploadIds.push(upload.id)
    if (stage) await service.putChunk(ownerUserId, upload.id, 0, body, contentType)
    return upload
  })
}

function installClaimBarrier(timing: "before" | "after") {
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let held = false

  async function withBarrier<T>(actor: DatabaseActor, work: (db: PoolClient) => Promise<T>): Promise<T> {
    return withActor(actor, async (db) => {
      async function query(sql: string, values: readonly unknown[] = []) {
        const isClaim = !held && sql.includes("UPDATE moc_private.storage_uploads SET status = 'processing'")
        if (isClaim) {
          held = true
          if (timing === "before") { reached.resolve(); await release.promise }
        }
        const result = await db.query(sql, [...values])
        if (isClaim && timing === "after") { reached.resolve(); await release.promise }
        return result
      }
      return work({ query } as unknown as PoolClient)
    })
  }

  vi.spyOn(database, "withActor").mockImplementation(withBarrier)
  return { reached: reached.promise, release: () => release.resolve() }
}

suite("upload staging lifetime in disposable PostgreSQL and S3 fixtures", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl
    vi.stubEnv("AWS_ACCESS_KEY_ID", "upload-fixture")
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "upload-fixture")
    vi.stubEnv("SUPABASE_STORAGE_S3_REGION", "us-east-1")
    vi.stubEnv("SUPABASE_STORAGE_S3_ENDPOINT", "http://127.0.0.1:1")
    workspace = await createMembershipFixture(pool!, 2)
  })

  beforeEach(() => {
    store = new MemoryS3()
    vi.spyOn(S3Client.prototype, "send").mockImplementation(store.send.bind(store) as typeof S3Client.prototype.send)
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await pool!.query("DELETE FROM moc_private.storage_objects WHERE upload_id=ANY($1::uuid[])", [uploadIds])
    await pool!.query("DELETE FROM moc_private.storage_uploads WHERE id=ANY($1::uuid[])", [uploadIds])
    uploadIds.length = 0
    await changeUploaderRole("admin")
  })

  afterAll(async () => {
    await pool?.end()
    vi.unstubAllEnvs()
  })

  test("keeps old referenced chunks and in-flight chunks until their upload finishes", async () => {
    const upload = await createUpload()
    const inFlight = `${upload.stagingPrefix}/000001/in-flight`
    const oldOrphan = "avatars/.staging/missing/000000/orphan"
    const freshOrphan = "avatars/.staging/missing/000000/recent"
    store.objects.set(inFlight, { bytes: body, lastModified: new Date(Date.now() - 7_200_000) })
    store.objects.set(oldOrphan, { bytes: body, lastModified: new Date(Date.now() - 7_200_000) })
    store.objects.set(freshOrphan, { bytes: body, lastModified: new Date() })
    expect(await cleanupOrphanStagingObjects()).toBe(1)
    expect(store.objects.has(oldOrphan)).toBe(false)
    expect(store.objects.has(inFlight)).toBe(true)
    expect(store.objects.has(freshOrphan)).toBe(true)
    expect((await pool!.query("SELECT count(*)::int AS count FROM moc_private.storage_upload_chunks WHERE upload_id=$1", [upload.id])).rows[0].count).toBe(1)

    await withActor({ userId: ownerId, workspaceId: null, role: "moc_app" }, async (db) => {
      await new StorageUploadService(new PostgresUploadRepository(db), new S3UploadObjectStore()).finalize(ownerId, upload.id)
    })
    expect(await processUploadJobs(1)).toEqual({ processed: 1, failed: 0 })
    expect(store.objects.get(`${upload.bucket}/${upload.objectPath}`)?.bytes).toEqual(body)
    expect(await cleanupOrphanStagingObjects()).toBe(1)
    expect(store.objects.has(inFlight)).toBe(false)
  })

  test("an identical retry preserves the committed chunk through a transient database error", async () => {
    const upload = await createUpload()
    await expect(withActor({ userId: ownerId, workspaceId: null, role: "moc_app" }, async (db) => {
      const repository = new PostgresUploadRepository(db)
      vi.spyOn(repository, "addChunk").mockRejectedValueOnce(new Error("Database reset"))
      await new StorageUploadService(repository, new S3UploadObjectStore()).putChunk(ownerId, upload.id, 0, body, "image/png")
    })).rejects.toMatchObject({ status: 503, code: "storage_unavailable" })
    expect(store.objects.size).toBe(1)
    expect(await cleanupOrphanStagingObjects()).toBe(0)
    await withActor({ userId: ownerId, workspaceId: null, role: "moc_app" }, async (db) => {
      const service = new StorageUploadService(new PostgresUploadRepository(db), new S3UploadObjectStore())
      expect(await service.putChunk(ownerId, upload.id, 0, body, "image/png")).toEqual({ duplicate: true })
      await service.finalize(ownerId, upload.id)
    })
    expect(await processUploadJobs(1)).toEqual({ processed: 1, failed: 0 })
  })

  test("keeps bytes when a chunk insert commits before its result is lost", async () => {
    const upload = await createUpload()
    await pool!.query("DELETE FROM moc_private.storage_upload_chunks WHERE upload_id=$1", [upload.id])
    class AmbiguousRepository extends PostgresUploadRepository {
      async addChunk(id: string, index: number, chunk: Omit<StoredChunk, "index">): Promise<"created" | "same" | "conflict"> {
        await super.addChunk(id, index, chunk)
        throw new Error("Connection lost after commit")
      }
    }
    const service = new StorageUploadService(new AmbiguousRepository(pool!), new S3UploadObjectStore())
    await expect(service.putChunk(ownerId, upload.id, 0, body, "image/png")).rejects.toMatchObject({ status: 503 })
    expect(store.objects.size).toBe(1)
    expect((await pool!.query("SELECT count(*)::int AS count FROM moc_private.storage_upload_chunks WHERE upload_id=$1", [upload.id])).rows[0].count).toBe(1)
    const retry = new StorageUploadService(new PostgresUploadRepository(pool!), new S3UploadObjectStore())
    expect(await retry.putChunk(ownerId, upload.id, 0, body, "image/png")).toEqual({ duplicate: true })
  })

  test.each(["batch", "object", "multipart"] as const)("retains expired cleanup references after %s deletion fails", async (failure) => {
    const upload = await createUpload(true, true)
    if (failure === "batch") store.failBatchDeletion = true
    if (failure === "object") store.failObjectDeletion = true
    if (failure === "multipart") {
      const multipart = await startMultipart(upload.bucket, upload.objectPath, upload.contentType)
      await pool!.query("UPDATE moc_private.storage_finalize_jobs SET multipart_upload_id=$2 WHERE upload_id=$1", [upload.id, multipart])
      store.failMultipartAbort = true
    }
    await expect(cleanupExpiredUploads()).rejects.toThrow()
    expect((await pool!.query("SELECT status FROM moc_private.storage_uploads WHERE id=$1", [upload.id])).rows[0].status).toBe("aborted")
    expect((await pool!.query("SELECT count(*)::int AS count FROM moc_private.storage_upload_chunks WHERE upload_id=$1", [upload.id])).rows[0].count).toBe(1)
    expect(await cleanupExpiredUploads()).toBe(1)
    expect((await pool!.query("SELECT state,multipart_upload_id FROM moc_private.storage_finalize_jobs WHERE upload_id=$1", [upload.id])).rows[0]).toEqual({ state: "aborted", multipart_upload_id: null })
    expect(store.objects.size).toBe(0)
    expect(store.multiparts.size).toBe(0)
  })

  test("does not finalize or publish an upload when expiry wins its claim race", async () => {
    const upload = await createUpload(true, true)
    const barrier = installClaimBarrier("before")
    const finalizing = processUploadJobs(1)
    await barrier.reached
    const expiring = cleanupExpiredUploads()
    try {
      await expect.poll(async () => (await pool!.query("SELECT status FROM moc_private.storage_uploads WHERE id=$1", [upload.id])).rows[0].status).toBe("aborted")
    } finally { barrier.release() }
    expect(await finalizing).toEqual({ processed: 0, failed: 0 })
    expect(await expiring).toBe(1)
    expect(store.objects.size).toBe(0)
    expect((await pool!.query("SELECT count(*)::int AS count FROM moc_private.storage_objects WHERE upload_id=$1", [upload.id])).rows[0].count).toBe(0)
  })

  test("expiry skips a claimed upload and preserves its completed object", async () => {
    const upload = await createUpload(true, true)
    const barrier = installClaimBarrier("after")
    const finalizing = processUploadJobs(1)
    await barrier.reached
    try { expect(await cleanupExpiredUploads()).toBe(0) }
    finally { barrier.release() }
    expect(await finalizing).toEqual({ processed: 1, failed: 0 })
    expect(await cleanupExpiredUploads()).toBe(0)
    expect(store.objects.get(`${upload.bucket}/${upload.objectPath}`)?.bytes).toEqual(body)
  })

  test("a staging deletion failure after finalization leaves the published bytes available", async () => {
    const upload = await createUpload(true)
    store.failBatchDeletion = true
    expect(await processUploadJobs(1)).toEqual({ processed: 0, failed: 1 })
    const saved = await pool!.query("SELECT status FROM moc_private.storage_uploads WHERE id=$1", [upload.id])
    expect(saved.rows[0].status).toBe("complete")
    expect(store.objects.get(`${upload.bucket}/${upload.objectPath}`)?.bytes).toEqual(body)
    expect(await cleanupOrphanStagingObjects()).toBe(1)
    expect(store.objects.size).toBe(1)
    expect(store.objects.get(`${upload.bucket}/${upload.objectPath}`)?.bytes).toEqual(body)
  })

  test.each([
    { purpose: "broadcast-audio", revokedRole: "viewer" },
    { purpose: "quote-image", revokedRole: "editor" },
  ] as const)("rechecks $purpose permission on staged upload writes while preserving owner cancellation", async ({ purpose, revokedRole }) => {
    const unstaged = await createWorkspaceUpload(purpose, false)
    const staged = await createWorkspaceUpload(purpose)
    await changeUploaderRole(revokedRole)

    await expect(asUploader((service, userId) => service.putChunk(userId, unstaged.id, 0, body, unstaged.contentType)))
      .rejects.toMatchObject({ status: 403, code: "forbidden" })
    await expect(asUploader((service, userId) => service.finalize(userId, staged.id)))
      .rejects.toMatchObject({ status: 403, code: "forbidden" })
    await expect(asUploader((_service, _userId, db) => new PostgresUploadRepository(db).enqueue(staged.id)))
      .rejects.toMatchObject({ code: "42501" })
    expect(store.objects.size).toBe(1)
    expect(await asUploader((service, userId) => service.status(userId, staged.id))).toMatchObject({ status: "uploading", result: null })
    expect(await asUploader((service, userId) => service.abort(userId, staged.id))).toEqual({ status: "aborted" })
    expect(store.objects.size).toBe(0)
  })

  test("preserves the accepted completion receipt after a workspace role change", async () => {
    const upload = await createWorkspaceUpload("broadcast-audio")
    await asUploader((service, userId) => service.finalize(userId, upload.id))
    expect(await processUploadJobs(1)).toEqual({ processed: 1, failed: 0 })
    await changeUploaderRole("viewer")
    expect(await asUploader((service, userId) => service.finalize(userId, upload.id))).toEqual({ status: "complete" })
    expect(await asUploader((service, userId) => service.status(userId, upload.id))).toMatchObject({ status: "complete", result: { path: upload.objectPath } })
    expect(store.objects.get(`${upload.bucket}/${upload.objectPath}`)?.bytes).toEqual(body)
  })

  test.each(["queued", "assembling"] as const)("cleans up a %s upload when authority is lost before publication", async (phase) => {
    const upload = await createWorkspaceUpload("quote-image")
    await asUploader((service, userId) => service.finalize(userId, upload.id))

    if (phase === "assembling") {
      const completing = Promise.withResolvers<void>()
      const release = Promise.withResolvers<void>()
      async function sendWithBarrier(command: unknown): Promise<unknown> {
        if (command instanceof CompleteMultipartUploadCommand) { completing.resolve(); await release.promise }
        return store.send(command)
      }
      vi.mocked(S3Client.prototype.send).mockImplementation(sendWithBarrier as typeof S3Client.prototype.send)
      const finalizing = processUploadJobs(1)
      await Promise.race([completing.promise, finalizing])
      try { await changeUploaderRole("editor") }
      finally { release.resolve() }
      expect(await finalizing).toEqual({ processed: 0, failed: 1 })
      expect(store.objects.has(`${upload.bucket}/${upload.objectPath}`)).toBe(true)
    } else {
      await changeUploaderRole("editor")
      expect(await processUploadJobs(1)).toEqual({ processed: 0, failed: 1 })
      expect(store.objects.has(`${upload.bucket}/${upload.objectPath}`)).toBe(false)
    }

    expect(await asUploader((service, userId) => service.status(userId, upload.id))).toMatchObject({ status: "aborted", errorCode: "forbidden", result: null })
    expect((await pool!.query("SELECT count(*)::int AS count FROM moc_private.storage_objects WHERE upload_id=$1", [upload.id])).rows[0].count).toBe(0)
    expect(await cleanupExpiredUploads()).toBe(1)
    expect(store.objects.size).toBe(0)
    expect(store.multiparts.size).toBe(0)
  })
})
