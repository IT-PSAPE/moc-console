import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { S3Client } from "@aws-sdk/client-s3"
import { vi } from "vitest"
import { withActor } from "@moc/backend/database"
import { processUploadJobs } from "@moc/backend/storage/finalize-worker"
import { PostgresUploadRepository } from "@moc/backend/storage/postgres-upload-repository"
import { S3UploadObjectStore } from "@moc/backend/storage/s3"
import { StorageUploadService } from "@moc/backend/storage/upload-service"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { operations } from "../../../../apps/api/server/platform/broadcasts"
import { createMembershipFixture } from "../../../apps/api/server/platform/membership-integrity-fixture"
import { MemoryS3 } from "./memory-s3.fixture"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const target = databaseUrl ? new URL(databaseUrl) : null
const host = target?.searchParams.get("host") ?? target?.hostname ?? ""
const isLocal = host.startsWith("/") || ["127.0.0.1", "localhost", "[::1]"].includes(host)
export const enabled = Boolean(databaseUrl && isLocal)
export const pool = enabled ? new Pool({ connectionString: databaseUrl }) : null
export const store = new MemoryS3()
export let workspaceId = ""
export let ownerId = ""
export let otherAdminId = ""
const users: string[] = []
const uploadIds: string[] = []
const broadcastIds: string[] = []

export async function setup(): Promise<void> {
  process.env.DATABASE_URL = databaseUrl
  vi.stubEnv("AWS_ACCESS_KEY_ID", "cleanup-fixture")
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "cleanup-fixture")
  vi.stubEnv("SUPABASE_STORAGE_S3_REGION", "us-east-1")
  vi.stubEnv("SUPABASE_STORAGE_S3_ENDPOINT", "http://127.0.0.1:1")
  const fixture = await createMembershipFixture(pool!, 2)
  workspaceId = fixture.workspaceId
  ;[ownerId, otherAdminId] = fixture.users
  users.push(...fixture.users)
}

export function reset(): void {
  vi.spyOn(S3Client.prototype, "send").mockImplementation(store.send.bind(store) as typeof S3Client.prototype.send)
}

export async function cleanup(): Promise<void> {
  vi.restoreAllMocks()
  await pool!.query("DELETE FROM public.broadcasts WHERE workspace_id=$1", [workspaceId])
  await pool!.query("DELETE FROM moc_private.broadcast_media_cleanup WHERE workspace_id=$1", [workspaceId])
  await pool!.query("DELETE FROM moc_private.storage_objects WHERE workspace_id=$1", [workspaceId])
  await pool!.query("DELETE FROM moc_private.storage_uploads WHERE id=ANY($1::uuid[])", [uploadIds])
  await pool!.query("DELETE FROM moc_private.entity_creation_receipts WHERE workspace_id=$1", [workspaceId])
  await pool!.query("DELETE FROM public.broadcast_revisions WHERE broadcast_id=ANY($1::uuid[])", [broadcastIds])
  await pool!.query("DELETE FROM public.broadcast_revision_counters WHERE broadcast_id=ANY($1::uuid[])", [broadcastIds])
  uploadIds.length = 0
  broadcastIds.length = 0
  store.objects.clear()
  store.events.length = 0
  store.failObjectDeletion = false
}

export async function teardown(): Promise<void> {
  const client = await pool!.connect()
  try {
    await client.query("BEGIN")
    await client.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
    await client.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [users])
    await client.query("COMMIT")
  } finally { await client.query("ROLLBACK"); client.release(); await pool!.end() }
  vi.unstubAllEnvs()
}

export async function registerMedia(expiresAt?: string): Promise<string> {
  const id = randomUUID()
  const path = `moc-uploads/${workspaceId}/${ownerId}/broadcast-media/${id}.mp3`
  if (expiresAt) {
    await pool!.query(
      `INSERT INTO moc_private.storage_uploads (id,owner_user_id,workspace_id,purpose,bucket,object_path,staging_prefix,file_name,expected_size,content_type,expected_chunks,status,expires_at)
       VALUES ($1,$2,$3,'broadcast-audio','broadcast-media',$4,$5,'track.mp3',4,'audio/mpeg',1,'complete',$6)`,
      [id, ownerId, workspaceId, path, `broadcast-media/.staging/${id}`, expiresAt],
    )
    uploadIds.push(id)
  }
  await pool!.query(
    `INSERT INTO moc_private.storage_objects (bucket,object_path,owner_user_id,workspace_id,purpose,byte_size,content_type,sha256,upload_id)
     VALUES ('broadcast-media',$1,$2,$3,'broadcast-audio',4,'audio/mpeg',repeat('a',64),$4)`,
    [path, ownerId, workspaceId, expiresAt ? id : null],
  )
  store.objects.set(`broadcast-media/${path}`, { bytes: new Uint8Array([1, 2, 3, 4]), lastModified: new Date() })
  return path
}

export async function uploadVideoAsset(userId: string, purpose: "broadcast-video" | "broadcast-captions", content: string): Promise<{ id: string; path: string }> {
  const bytes = new TextEncoder().encode(content)
  const contentType = purpose === "broadcast-video" ? "video/mp4" : "text/vtt"
  const upload = await withActor({ userId, workspaceId, role: "moc_app" }, async (db) => {
    const service = new StorageUploadService(new PostgresUploadRepository(db), new S3UploadObjectStore())
    const manifest = await service.create({ ownerUserId: userId, workspaceId, purpose, size: bytes.length, contentType, fileName: purpose === "broadcast-video" ? "clip.mp4" : "clip.vtt" })
    uploadIds.push(manifest.id)
    await service.putChunk(userId, manifest.id, 0, bytes, contentType)
    await service.finalize(userId, manifest.id)
    return manifest
  })
  await processUploadJobs(1)
  return { id: upload.id, path: upload.objectPath }
}

export function createInput(path: string): Record<string, unknown> {
  const id = randomUUID()
  broadcastIds.push(id)
  return {
    id, workspaceId, title: "Cleanup integrity", description: "", slug: `cleanup-${id}`, kind: "audio",
    items: [{ id: null, title: "Track", sortOrder: 0, storageBucket: "broadcast-media", storagePath: path,
      mimeType: "audio/mpeg", fileSizeBytes: 4, durationSeconds: 1, createdAt: null }],
  }
}

export async function createBroadcast(path: string): Promise<Broadcast> {
  return withActor({ userId: ownerId, workspaceId, role: "moc_app" }, async db =>
    operations.create.run({ db, userId: ownerId, workspaceId }, createInput(path)) as Promise<Broadcast>)
}

export async function deleteBroadcast(id: string): Promise<unknown> {
  return withActor({ userId: otherAdminId, workspaceId, role: "moc_app" }, async db => {
    const context = { db, userId: otherAdminId, workspaceId }
    const record = await operations.getById.run(context, { id }) as Broadcast
    return operations.delete.run(context, { id, workspaceId, expectedUpdatedAt: record.updatedAt })
  })
}

export async function queued(path: string): Promise<Array<Record<string, unknown>>> {
  return (await pool!.query("SELECT * FROM moc_private.broadcast_media_cleanup WHERE object_path=$1", [path])).rows
}
