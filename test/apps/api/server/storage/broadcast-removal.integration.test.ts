import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { withActor } from "@moc/backend/database"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import type { ApiRequest, ApiResponse } from "../../../../../apps/api/server/http"
import { operations } from "../../../../../apps/api/server/platform/broadcasts"
import { authCookieHeaders, configureAuthSessionTestEnvironment, mockAuthSessionResponse } from "../../auth-test-session"

const deleteBytes = vi.fn(async () => ({}))
vi.doMock("@moc/backend/storage/s3", async () => {
  const actual = await vi.importActual<typeof import("@moc/backend/storage/s3")>("@moc/backend/storage/s3")
  return { ...actual, getStorageClient: () => ({ send: deleteBytes }) }
})
const { handleStorageRequest } = await import("../../../../../apps/api/server/storage/handler")

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const userId = randomUUID()
const roleId = randomUUID()
const broadcastIds: string[] = []
let restoreAuth: () => void = () => undefined

function captureResponse() {
  let status = 200
  let body: unknown
  const response = {
    status(code: number) { status = code; return this },
    json(value: unknown) { body = value },
    setHeader() {},
    end() {},
    write() { return true },
    once() { return this },
    get statusCode() { return status },
    set statusCode(code: number) { status = code },
  }
  return { response: response as ApiResponse & { statusCode: number; write: (chunk: Uint8Array) => boolean; once: (event: "drain", listener: () => void) => unknown; end: () => void }, get status() { return status }, get body() { return body } }
}

async function registerObject(): Promise<string> {
  const path = `moc-uploads/${workspaceId}/${userId}/broadcast-media/${randomUUID()}.mp3`
  await pool!.query(
    `INSERT INTO moc_private.storage_objects (bucket,object_path,owner_user_id,workspace_id,purpose,byte_size,content_type,sha256)
     VALUES ('broadcast-media',$1,$2,$3,'broadcast-audio',100,'audio/mpeg',repeat('a',64))`,
    [path, userId, workspaceId],
  )
  return path
}

function createInput(path: string) {
  const id = randomUUID()
  broadcastIds.push(id)
  return {
    id, workspaceId, title: "Storage integrity", description: "", slug: `storage-${id}`, kind: "audio",
    items: [{ id: null, title: "Protected track", sortOrder: 0, storageBucket: "broadcast-media", storagePath: path, mimeType: "audio/mpeg", fileSizeBytes: 100, durationSeconds: 10, createdAt: null }],
  }
}

async function removeObject(path: string) {
  const target = captureResponse()
  await handleStorageRequest({
    method: "DELETE", url: "/api/storage/objects/broadcast-media",
    headers: { ...authCookieHeaders, "x-moc-workspace": workspaceId },
    body: { purpose: "broadcast-audio", workspaceId, paths: [path] },
  } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response)
  return target
}

suite("Broadcast attachment and storage removal against PostgreSQL", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl
    restoreAuth = configureAuthSessionTestEnvironment()
    vi.stubEnv("ALLOWED_ORIGINS", authCookieHeaders.origin)
    mockAuthSessionResponse(userId)
    vi.stubGlobal("fetch", async () => { throw new Error("Unexpected external request") })
    await pool!.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Storage tester\',$2)', [userId, `storage-${userId}@example.test`])
    await pool!.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Storage','Tester',$2)", [userId, `storage-${userId}@example.test`])
    await pool!.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,'Storage integrity',$2)", [workspaceId, `storage-${workspaceId}`])
    await pool!.query("INSERT INTO public.roles (id,name,can_create,can_read,can_update,can_delete,can_manage_roles) VALUES ($1,$2,true,true,true,true,false)", [roleId, `storage-${roleId}`])
    await pool!.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3)", [workspaceId, userId, roleId])
  })

  beforeEach(() => { deleteBytes.mockReset(); deleteBytes.mockResolvedValue({}) })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.broadcast_revisions WHERE broadcast_id=ANY($1::uuid[])", [broadcastIds])
    await pool.query("DELETE FROM public.broadcast_revision_counters WHERE broadcast_id=ANY($1::uuid[])", [broadcastIds])
    await pool.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
    await pool.query("DELETE FROM moc_private.broadcast_media_cleanup WHERE workspace_id=$1", [workspaceId])
    await pool.query("DELETE FROM moc_private.storage_objects WHERE owner_user_id=$1", [userId])
    await pool.query('DELETE FROM moc_auth."user" WHERE id=$1', [userId])
    await pool.query("DELETE FROM public.roles WHERE id=$1", [roleId])
    await pool.end()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    restoreAuth()
  })

  test("rejects deletion of published media before S3 or metadata deletion", async () => {
    const path = await registerObject()
    const input = createInput(path)
    await withActor({ userId, workspaceId, role: "moc_app" }, async (db) => {
      return operations.create.run({ db, userId, workspaceId }, input)
    })
    const result = await removeObject(path)
    expect(result.status).toBe(409)
    expect(result.body).toMatchObject({ error: { code: "conflict", message: "This media is still attached to a broadcast" } })
    expect(deleteBytes).not.toHaveBeenCalled()
    const objects = await pool!.query("SELECT object_path FROM moc_private.storage_objects WHERE object_path=$1", [path])
    expect(objects.rows).toEqual([{ object_path: path }])
    const broadcast = await withActor({ userId: null, workspaceId: null, role: "moc_public" }, async (db) => {
      return operations.getPublicById.run({ db, userId: "", workspaceId: "" }, { id: input.id }) as Promise<Broadcast>
    })
    expect(broadcast.items[0].storagePath).toBe(path)
  })

  test("waits for an in-flight attachment then checks its newly committed reference", async () => {
    const path = await registerObject()
    const input = createInput(path)
    const attached = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const creating = withActor({ userId, workspaceId, role: "moc_app" }, async (db) => {
      await operations.create.run({ db, userId, workspaceId }, input)
      attached.resolve()
      await release.promise
    })
    await attached.promise
    const removing = removeObject(path)
    try {
      await expect.poll(async () => {
        const waiting = await pool!.query(`SELECT 1 FROM pg_stat_activity WHERE wait_event_type='Lock'
          AND query LIKE '%ORDER BY object_path COLLATE "C" FOR UPDATE%'`)
        return waiting.rows.length
      }).toBeGreaterThan(0)
    } finally {
      release.resolve()
    }
    await creating
    expect((await removing).status).toBe(409)
    expect(deleteBytes).not.toHaveBeenCalled()
  })

  test("cannot attach an object removed before its byte cleanup finishes", async () => {
    const path = await registerObject()
    const deleting = Promise.withResolvers<void>()
    const finish = Promise.withResolvers<object>()
    deleteBytes.mockImplementationOnce(async () => { deleting.resolve(); return finish.promise })
    const removal = removeObject(path)
    await deleting.promise
    try {
      await expect(withActor({ userId, workspaceId, role: "moc_app" }, async (db) => {
        return operations.create.run({ db, userId, workspaceId }, createInput(path))
      })).rejects.toMatchObject({ status: 409, code: "upload_unavailable" })
    } finally {
      finish.resolve({})
    }
    expect((await removal).status).toBe(200)
  })

  test("does not restore attachable metadata when byte deletion fails", async () => {
    const path = await registerObject()
    deleteBytes.mockRejectedValueOnce(new Error("Object store temporarily unavailable"))
    expect((await removeObject(path)).status).toBe(500)
    const objects = await pool!.query("SELECT object_path FROM moc_private.storage_objects WHERE object_path=$1", [path])
    expect(objects.rows).toEqual([])
    await expect(withActor({ userId, workspaceId, role: "moc_app" }, async (db) => {
      return operations.create.run({ db, userId, workspaceId }, createInput(path))
    })).rejects.toMatchObject({ status: 409, code: "upload_unavailable" })
  })
})
