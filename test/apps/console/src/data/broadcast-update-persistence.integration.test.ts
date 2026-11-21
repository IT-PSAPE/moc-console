import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest"
import { processBroadcastMediaCleanup } from "@moc/backend/storage/broadcast-media-cleanup"
import { EditableConflictError } from "../../../../../apps/console/src/utils/editable-conflict-error"
import type { UpdateBroadcastParams } from "../../../../../apps/console/src/data/mutate-broadcasts"
import { client, failures, file, mutations, reset, upload } from "./broadcast-persistence.fixture"
import * as fixture from "../../../../packages/backend/storage/broadcast-cleanup.fixture"

const suite = fixture.enabled ? describe : describe.skip

async function editParams(): Promise<UpdateBroadcastParams> {
  const current = await fixture.createBroadcast(await fixture.registerMedia())
  return {
    id: current.id, workspaceId: fixture.workspaceId, expectedUpdatedAt: current.updatedAt,
    title: current.title, description: current.description, kind: current.kind, currentItems: current.items,
    items: [{ source: "existing", id: current.items[0].id }, { source: "upload", clientId: "added", file }],
    attempt: mutations.createBroadcastAttempt(),
  }
}

suite("Broadcast add-files form recovery through SDK, API and PostgreSQL", () => {
  beforeAll(fixture.setup)
  beforeEach(fixture.reset)
  afterEach(reset)
  afterAll(fixture.teardown)

  test("an unchanged retry reconciles the committed playlist without duplicate uploads or item identities", async () => {
    const params = await editParams()
    failures.loseUpdateReply = true
    failures.rejectRead = true
    await expect(mutations.updateBroadcast(params)).rejects.toThrow("The save could not be confirmed")
    failures.rejectRead = false
    const committed = await client.broadcasts.getById(params.id, fixture.workspaceId)
    const retried = await mutations.updateBroadcast({ ...params })
    expect(retried).toEqual(committed)
    expect(retried.items).toHaveLength(2)
    expect(upload).toHaveBeenCalledTimes(1)
    expect((await fixture.pool!.query("SELECT count(*)::int AS count FROM public.broadcast_revisions WHERE broadcast_id=$1", [params.id])).rows[0].count).toBe(2)
  })

  test("newer form edits remain explicit after an ambiguous save is confirmed", async () => {
    const params = await editParams()
    failures.loseUpdateReply = true
    failures.rejectRead = true
    await expect(mutations.updateBroadcast(params)).rejects.toThrow("The save could not be confirmed")
    failures.rejectRead = false
    const latest = (await client.broadcasts.getById(params.id, fixture.workspaceId))!
    await expect(mutations.updateBroadcast({ ...params, title: "Newer draft" })).rejects.toBeInstanceOf(EditableConflictError)
    const saved = await mutations.updateBroadcast({ ...params, title: "Newer draft", expectedUpdatedAt: latest.updatedAt, currentItems: latest.items })
    expect(saved.title).toBe("Newer draft")
    expect(saved.items.map(item => item.id)).toEqual(latest.items.map(item => item.id))
    expect(upload).toHaveBeenCalledTimes(1)
  })

  test("a cached, never-attached upload removed after a rejected save can be uploaded again", async () => {
    const params = await editParams()
    params.expectedUpdatedAt = "2000-01-01T00:00:00.000001Z"
    await expect(mutations.updateBroadcast(params)).rejects.toBeInstanceOf(EditableConflictError)
    const oldPath = params.attempt!.uploads[0].storagePath
    await fixture.pool!.query("UPDATE moc_private.broadcast_media_cleanup SET next_attempt_at=now()-interval '1 second' WHERE object_path=$1", [oldPath])
    await processBroadcastMediaCleanup()
    const latest = (await client.broadcasts.getById(params.id, fixture.workspaceId))!
    const saved = await mutations.updateBroadcast({ ...params, expectedUpdatedAt: latest.updatedAt, currentItems: latest.items })
    expect(saved.items).toHaveLength(2)
    expect(saved.items[1].storagePath).not.toBe(oldPath)
    expect(upload).toHaveBeenCalledTimes(2)
  })
})
