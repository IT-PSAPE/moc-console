import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest"
import { processBroadcastMediaCleanup } from "@moc/backend/storage/broadcast-media-cleanup"
import { CreatedRecordReviewError } from "../../../../../apps/console/src/utils/created-record-review-error"
import { client, commands, createParams, failures, mutations, remove, reset, upload } from "./broadcast-persistence.fixture"

import * as fixture from "../../../../packages/backend/storage/broadcast-cleanup.fixture"

const suite = fixture.enabled ? describe : describe.skip

suite("Broadcast form creation through SDK, API and PostgreSQL", () => {
  beforeAll(fixture.setup)
  beforeEach(fixture.reset)
  afterEach(reset)
  afterAll(fixture.teardown)

  test("retries a committed create after lost reply and unavailable confirmation without another upload, slug, item or row", async () => {
    const params = createParams()
    failures.loseCreateReply = true
    failures.rejectRead = true
    await expect(mutations.createBroadcast(params)).rejects.toThrow("The save could not be confirmed")
    const submitted = commands.find(command => command.operation === "create")!.input
    failures.rejectRead = false
    const saved = await mutations.createBroadcast({ ...params })
    expect(saved).toMatchObject({ id: params.attempt.id, slug: submitted.slug, title: params.title })
    expect(saved.items).toHaveLength(1)
    expect(upload).toHaveBeenCalledTimes(1)
    expect(commands.filter(command => command.operation === "create").map(command => command.input)).toEqual([submitted, submitted])
    expect((await fixture.pool!.query("SELECT count(*)::int AS count FROM public.broadcasts WHERE workspace_id=$1", [fixture.workspaceId])).rows[0].count).toBe(1)
    expect((await fixture.pool!.query("SELECT count(*)::int AS count FROM public.broadcast_revisions WHERE broadcast_id=$1", [saved.id])).rows[0].count).toBe(1)
    await mutations.discardBroadcastAttempt(params.attempt, params)
    expect(remove).not.toHaveBeenCalled()
  })

  test("a changed form confirms the original creation and provides its review link without overwriting or duplicating", async () => {
    const params = createParams()
    failures.loseCreateReply = true
    failures.rejectRead = true
    await expect(mutations.createBroadcast(params)).rejects.toThrow("The save could not be confirmed")
    failures.rejectRead = false
    await expect(mutations.createBroadcast({ ...params, title: "Newer unsaved draft" })).rejects.toBeInstanceOf(CreatedRecordReviewError)
    expect((await client.broadcasts.getById(params.attempt.id, fixture.workspaceId))?.title).toBe(params.title)
    expect(upload).toHaveBeenCalledTimes(1)
  })

  test("a never-committed form survives upload cleanup and reuploads once with its original creation id and slug", async () => {
    const params = createParams()
    failures.rejectCreate = true
    failures.rejectRead = true
    await expect(mutations.createBroadcast(params)).rejects.toThrow("The save could not be confirmed")
    const original = commands.find(command => command.operation === "create")!.input
    const oldPath = params.attempt.uploads[0].storagePath
    await fixture.pool!.query("UPDATE moc_private.broadcast_media_cleanup SET next_attempt_at=now()-interval '1 second' WHERE object_path=$1", [oldPath])
    expect(await processBroadcastMediaCleanup()).toEqual({ removed: 1, deferred: 0 })
    expect(fixture.store.objects.has(`broadcast-media/${oldPath}`)).toBe(false)
    failures.rejectCreate = false
    failures.rejectRead = false
    const saved = await mutations.createBroadcast(params)
    expect(saved).toMatchObject({ id: original.id, slug: original.slug })
    expect(saved.items[0].storagePath).not.toBe(oldPath)
    expect(upload).toHaveBeenCalledTimes(2)
    expect((await fixture.pool!.query("SELECT count(*)::int AS count FROM public.broadcasts WHERE workspace_id=$1", [fixture.workspaceId])).rows[0].count).toBe(1)
  })

  test("a deleted creation receipt never resurrects the record or reuploads committed media", async () => {
    const params = createParams()
    failures.loseCreateReply = true
    failures.rejectRead = true
    await expect(mutations.createBroadcast(params)).rejects.toThrow("The save could not be confirmed")
    await fixture.deleteBroadcast(params.attempt.id)
    await processBroadcastMediaCleanup()
    failures.rejectRead = false
    await expect(mutations.createBroadcast(params)).rejects.toMatchObject({ code: "creation_removed", status: 409 })
    expect(await client.broadcasts.getById(params.attempt.id, fixture.workspaceId)).toBeNull()
    expect(upload).toHaveBeenCalledTimes(1)
  })

  test("scope changes cannot reuse uploads and discard uses the captured workspace", async () => {
    const params = createParams()
    failures.rejectCreate = true
    failures.rejectRead = true
    await expect(mutations.createBroadcast(params)).rejects.toThrow("The save could not be confirmed")
    await expect(mutations.createBroadcast({ ...params, workspaceId: "another-workspace" })).rejects.toThrow("belongs to another broadcast")
    await mutations.discardBroadcastAttempt(params.attempt, { ...params, workspaceId: "another-workspace" })
    expect(remove).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: params.workspaceId }))
    expect(upload).toHaveBeenCalledTimes(1)
  })
})
