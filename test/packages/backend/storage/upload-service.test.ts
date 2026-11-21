import { createHash, randomUUID } from "node:crypto"
import { describe, expect, test, vi } from "vitest"
import { StorageUploadService, type UploadManifest, type UploadRepository, type UploadObjectStore } from "../../../../packages/backend/src/storage/upload-service"
import { MAX_CHUNK_SIZE } from "../../../../packages/backend/src/storage/upload-protocol"

class MemoryUploads implements UploadRepository {
  readonly manifests = new Map<string, UploadManifest>()
  readonly chunks = new Map<string, Map<number, { key: string; size: number; sha256: string }>>()
  readonly queued = new Set<string>()
  async assertWritable() {}
  async create(manifest: UploadManifest) { this.manifests.set(manifest.id, manifest); this.chunks.set(manifest.id, new Map()) }
  async get(id: string) { return this.manifests.get(id) ?? null }
  async chunksFor(id: string) { return [...(this.chunks.get(id)?.entries() ?? [])].map(([index, value]) => ({ index, ...value })) }
  async addChunk(id: string, index: number, chunk: { key: string; size: number; sha256: string }) {
    const entries = this.chunks.get(id)!
    const prior = entries.get(index)
    if (prior) return prior.sha256 === chunk.sha256 && prior.size === chunk.size ? "same" : "conflict"
    entries.set(index, chunk)
    return "created"
  }
  async enqueue(id: string) { this.queued.add(id); this.manifests.set(id, { ...this.manifests.get(id)!, status: "queued" }) }
  async abort(id: string) { this.manifests.set(id, { ...this.manifests.get(id)!, status: "aborted" }) }
}

class MemoryObjects implements UploadObjectStore {
  readonly staging = new Map<string, Uint8Array>()
  async putStaging(key: string, body: Uint8Array) { this.staging.set(key, body.slice()) }
  async deleteStaging(keys: string[]) { keys.forEach((key) => this.staging.delete(key)) }
  async deleteObject() {}
}

const digest = (body: Uint8Array) => createHash("sha256").update(body).digest("hex")

function setup() {
  const repository = new MemoryUploads()
  const objects = new MemoryObjects()
  const service = new StorageUploadService(repository, objects, randomUUID)
  return { repository, objects, service }
}

describe("storage upload service", () => {
  test("keeps a session private to its owner", async () => {
    const { service } = setup()
    const session = await service.create({ ownerUserId: "owner-a", purpose: "avatar", size: MAX_CHUNK_SIZE + 1, contentType: "image/png", fileName: "face.png" })

    await expect(service.status("owner-b", session.id)).rejects.toMatchObject({ code: "not_found" })
  })

  test("keeps new multipart targets under the managed prefix and scopes workspace media to its uploader", async () => {
    const { service } = setup()
    const session = await service.create({
      ownerUserId: "owner-a", workspaceId: "workspace-a", purpose: "broadcast-audio",
      size: 8, contentType: "audio/mpeg", fileName: "track.mp3",
    })

    expect(session.objectPath).toMatch(/^moc-uploads\/workspace-a\/owner-a\/broadcast-media\//)
    expect(session.bucket).toBe("broadcast-media")
  })

  test.each(["audio/flac", "audio/x-flac"])("stages and queues broadcast audio with MIME type %s", async (contentType) => {
    const { service } = setup()
    const bytes = new Uint8Array([0x66, 0x4c, 0x61, 0x43])
    const input = { ownerUserId: "owner", workspaceId: "workspace", purpose: "broadcast-audio", size: bytes.length, fileName: "track.flac" }

    await expect(service.create({ ...input, contentType: "application/octet-stream" })).rejects.toMatchObject({ code: "invalid_upload" })
    await expect(service.create({ ...input, purpose: "broadcast-video", contentType })).rejects.toMatchObject({ code: "invalid_upload" })
    const upload = await service.create({ ...input, contentType })
    expect(upload).toMatchObject({ contentType, objectPath: expect.stringMatching(/\.flac$/) })
    await expect(service.putChunk(input.ownerUserId, upload.id, 0, bytes, "audio/wav")).rejects.toMatchObject({ code: "invalid_upload" })
    await expect(service.putChunk(input.ownerUserId, upload.id, 0, bytes, contentType)).resolves.toEqual({ duplicate: false })
    await expect(service.finalize(input.ownerUserId, upload.id)).resolves.toEqual({ status: "queued" })
  })

  test("creates quote images in workspace media and enforces image types", async () => {
    const { service } = setup()
    const input = { ownerUserId: "owner-a", purpose: "quote-image", size: 8, contentType: "image/webp", fileName: "field.webp" }
    await expect(service.create(input)).rejects.toMatchObject({ code: "invalid_upload" })
    await expect(service.create({ ...input, workspaceId: "workspace-a", contentType: "image/svg+xml" })).rejects.toMatchObject({ code: "invalid_upload" })
    await expect(service.create({ ...input, workspaceId: "workspace-a", size: 10 * 1024 * 1024 + 1 })).rejects.toMatchObject({ code: "invalid_upload" })
    await expect(service.create({ ...input, workspaceId: "workspace-a" })).resolves.toMatchObject({
      objectPath: expect.stringMatching(/^moc-uploads\/workspace-a\/owner-a\/daily-quote-images\/.*\.webp$/),
      bucket: "media",
      purpose: "quote-image",
    })
  })

  test("validates the UTF-8 WebVTT header before staging caption bytes", async () => {
    const { service, objects } = setup()
    const caption = new TextEncoder().encode("\uFEFFWEBVTT\r\n\r\n00:00.000 --> 00:01.000\r\nAn authored cue")
    const upload = await service.create({ ownerUserId: "owner", workspaceId: "workspace", purpose: "broadcast-captions",
      size: caption.length, contentType: "text/vtt", fileName: "captions.vtt" })
    expect(upload.objectPath.endsWith(".vtt")).toBe(true)
    await expect(service.putChunk("owner", upload.id, 0, new Uint8Array(caption.length), "text/vtt")).rejects.toMatchObject({ code: "invalid_upload" })
    expect(objects.staging.size).toBe(0)
    await expect(service.putChunk("owner", upload.id, 0, caption, "text/vtt")).resolves.toEqual({ duplicate: false })
    await expect(service.finalize("owner", upload.id)).resolves.toEqual({ status: "queued" })
  })

  test("accepts identical chunk retries and rejects conflicting bytes for an index", async () => {
    const { service, repository, objects } = setup()
    const session = await service.create({ ownerUserId: "owner-a", purpose: "avatar", size: 4, contentType: "image/png", fileName: "face.png" })
    const chunk = new Uint8Array([1, 2, 3, 4])

    await expect(service.putChunk("owner-a", session.id, 0, chunk, "image/png")).resolves.toMatchObject({ duplicate: false })
    await expect(service.putChunk("owner-a", session.id, 0, chunk, "image/png")).resolves.toMatchObject({ duplicate: true })
    await expect(service.putChunk("owner-a", session.id, 0, new Uint8Array([4, 3, 2, 1]), "image/png")).rejects.toMatchObject({ code: "conflict" })
    expect(repository.chunks.get(session.id)?.get(0)?.sha256).toBe(digest(chunk))
    expect(objects.staging.size).toBe(1)
  })

  test("preserves a referenced chunk when recording its identical retry fails", async () => {
    const { service, repository, objects } = setup()
    const session = await service.create({ ownerUserId: "owner-a", purpose: "avatar", size: 4, contentType: "image/png", fileName: "face.png" })
    const bytes = new Uint8Array([1, 2, 3, 4])
    await service.putChunk("owner-a", session.id, 0, bytes, "image/png")
    vi.spyOn(repository, "addChunk").mockRejectedValueOnce(new Error("Database connection reset"))

    await expect(service.putChunk("owner-a", session.id, 0, bytes, "image/png")).rejects.toMatchObject({ code: "storage_unavailable", status: 503 })
    const chunk = repository.chunks.get(session.id)?.get(0)
    expect(objects.staging.get(chunk!.key)).toEqual(bytes)
    await expect(service.putChunk("owner-a", session.id, 0, bytes, "image/png")).resolves.toEqual({ duplicate: true })
  })

  test("preserves ambiguously recorded bytes so the same chunk can be retried", async () => {
    const { service, repository, objects } = setup()
    const session = await service.create({ ownerUserId: "owner-a", purpose: "avatar", size: 4, contentType: "image/png", fileName: "face.png" })
    const bytes = new Uint8Array([1, 2, 3, 4])
    const addChunk = repository.addChunk.bind(repository)
    vi.spyOn(repository, "addChunk").mockImplementationOnce(async (...args) => {
      await addChunk(...args)
      throw new Error("Connection lost after recording chunk")
    })

    await expect(service.putChunk("owner-a", session.id, 0, bytes, "image/png")).rejects.toMatchObject({ code: "storage_unavailable", status: 503 })
    const chunk = repository.chunks.get(session.id)?.get(0)
    expect(objects.staging.get(chunk!.key)).toEqual(bytes)
    await expect(service.putChunk("owner-a", session.id, 0, bytes, "image/png")).resolves.toEqual({ duplicate: true })
  })

  test("requires a complete integrity-checked manifest before durable finalization", async () => {
    const { service, repository } = setup()
    const session = await service.create({ ownerUserId: "owner-a", purpose: "avatar", size: MAX_CHUNK_SIZE + 1, contentType: "image/png", fileName: "face.png" })
    await expect(service.finalize("owner-a", session.id)).rejects.toMatchObject({ code: "incomplete_upload" })

    await service.putChunk("owner-a", session.id, 0, new Uint8Array(MAX_CHUNK_SIZE), "image/png")
    await expect(service.finalize("owner-a", session.id)).rejects.toMatchObject({ code: "incomplete_upload" })
    await service.putChunk("owner-a", session.id, 1, new Uint8Array([5]), "image/png")

    await expect(service.finalize("owner-a", session.id)).resolves.toMatchObject({ status: "queued" })
    expect(repository.queued.has(session.id)).toBe(true)
    expect(await service.status("owner-a", session.id)).toMatchObject({ status: "queued" })
  })

  test("aborts the manifest and removes every private staging object", async () => {
    const { service, objects } = setup()
    const session = await service.create({ ownerUserId: "owner-a", purpose: "avatar", size: 4, contentType: "image/png", fileName: "face.png" })
    await service.putChunk("owner-a", session.id, 0, new Uint8Array([1, 2, 3, 4]), "image/png")

    await expect(service.abort("owner-a", session.id)).resolves.toMatchObject({ status: "aborted" })
    expect(objects.staging.size).toBe(0)
    await expect(service.putChunk("owner-a", session.id, 0, new Uint8Array([1, 2, 3, 4]), "image/png")).rejects.toMatchObject({ code: "upload_closed" })
  })
})
