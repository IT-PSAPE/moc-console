import { vi } from "vitest"
import { createMocClient, type StorageUploadInput, type StorageUploadResult } from "@moc/sdk"
import { withActor } from "@moc/backend/database"
import { createPlatformHandler } from "../../../../../apps/api/server/platform/handler"
import { operations } from "../../../../../apps/api/server/platform/broadcasts"
import { requireWorkspacePermission } from "../../../../../apps/api/server/workspace-access"
import * as fixture from "../../../../packages/backend/storage/broadcast-cleanup.fixture"

export const failures = { loseCreateReply: false, loseUpdateReply: false, rejectCreate: false, rejectRead: false }
export const commands: Array<{ operation: string; input: Record<string, unknown> }> = []
const handler = createPlatformHandler({ broadcasts: operations }, {
  authenticate: async () => ({ userId: fixture.ownerId, email: null }), authorize: requireWorkspacePermission,
  isAllowedOrigin: () => true, withActor,
})

async function fetchApi(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response> {
  const request = new Request(input, init)
  const command = JSON.parse(await request.text()) as { operation: string; input: Record<string, unknown> }
  commands.push(command)
  if ((command.operation === "create" && failures.rejectCreate) || (command.operation === "getById" && failures.rejectRead)) throw new TypeError("Connection unavailable")
  let status = 200
  let body: unknown
  const headers = new Headers()
  const response = {
    status(code: number) { status = code; return response }, json(value: unknown) { body = value },
    setHeader(name: string, value: string | string[]) { headers.set(name, Array.isArray(value) ? value.join(", ") : value) },
  }
  await handler({ method: request.method, headers: Object.fromEntries(request.headers.entries()), query: { capability: "broadcasts" }, body: command }, response)
  if (status === 200 && ((command.operation === "create" && failures.loseCreateReply) || (command.operation === "update" && failures.loseUpdateReply))) {
    failures.loseCreateReply = false
    failures.loseUpdateReply = false
    throw new TypeError("Reply lost after commit")
  }
  return new Response(JSON.stringify(body), { status, headers })
}

export const client = createMocClient("http://broadcast.test", { fetchImpl: fetchApi })
export const upload = vi.fn(async (input: StorageUploadInput): Promise<StorageUploadResult> => {
  if (input.workspaceId !== fixture.workspaceId || input.file.size !== 4) throw new Error("Unexpected fixture upload scope or size")
  const path = await fixture.registerMedia(new Date(Date.now() + 86_400_000).toISOString())
  const uploadId = path.split("/").at(-1)!.split(".")[0]
  return { uploadId, bucket: "broadcast-media", path, url: `/api/storage/broadcast-media/${path}`, size: input.file.size, contentType: input.file.type }
})
export const remove = vi.fn(async (): Promise<void> => undefined)
vi.doMock("../../../../../apps/console/src/lib/moc-client", () => ({ moc: { broadcasts: client.broadcasts, storage: { upload, remove } } }))
vi.doMock("@moc/utils/probe-media-file", () => ({ probeMediaFile: async () => ({ isDecodable: true, durationSeconds: 1 }) }))
export const mutations = await import("../../../../../apps/console/src/data/mutate-broadcasts")

export const file = new File([new Uint8Array([1, 2, 3, 4])], "track.mp3", { type: "audio/mpeg" })

export function createParams() {
  return { attempt: mutations.createBroadcastAttempt(), workspaceId: fixture.workspaceId, title: "Stable creation", description: "", kind: "audio" as const, files: [{ clientId: "one", file }] }
}

export async function reset(): Promise<void> {
  await fixture.cleanup()
  fixture.reset()
  upload.mockClear()
  remove.mockClear()
  commands.length = 0
  Object.assign(failures, { loseCreateReply: false, loseUpdateReply: false, rejectCreate: false, rejectRead: false })
}
