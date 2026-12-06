import type { TrackingResult } from "../../../../../apps/request/src/types/tracking"
import * as React from "react"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { HookRuntime, createMockReactModule } from "../../../broadcast/src/features/test-hook-runtime"

type Deferred<T> = {
  promise: Promise<T>
  reject: (reason?: unknown) => void
  resolve: (value: T) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason?: unknown) => void = () => undefined
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })
  return { promise, reject, resolve }
}

function createRequestResult(trackingCode: string): TrackingResult {
  return {
    id: trackingCode,
    trackingCode,
    type: "request",
    status: "not_started",
    title: `Request ${trackingCode}`,
    category: "general",
    categoryName: "General",
    requestedBy: "Requester",
    dueDate: "2026-10-22T09:00:00.000Z",
    who: "Team",
    what: "Prepare",
    whenText: "Tomorrow",
    whereText: "Hall",
    why: "Needed",
    how: "Together",
    flow: null,
    createdAt: "2026-10-20T09:00:00.000Z",
    updatedAt: "2026-10-20T09:00:00.000Z",
  }
}

async function flushAsync() {
  await Promise.resolve()
  await Promise.resolve()
}

let lookupImplementation: (code: string) => Promise<TrackingResult | null> = () => Promise.resolve(null)
const lookupTrackingCode = vi.fn((code: string) => lookupImplementation(code))
let deleteImplementation: (result: TrackingResult) => Promise<void> = () => Promise.resolve()
const deleteTrackedSubmission = vi.fn((result: TrackingResult) => deleteImplementation(result))

class TrackingSubmissionError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("react-router-dom", () => ({ useBlocker: () => ({ state: "unblocked" }) }))
vi.doMock("../../../../../apps/request/src/data/tracking-submissions", () => ({
  TrackingSubmissionError,
  deleteTrackedSubmission(result: TrackingResult) {
    return deleteTrackedSubmission(result)
  },
  lookupTrackingCode(code: string) {
    return lookupTrackingCode(code)
  },
}))

const { useTrackingLookup } = await import("../../../../../apps/request/src/features/hooks/use-tracking-lookup")

describe("useTrackingLookup", () => {
  beforeEach(() => {
    lookupImplementation = () => Promise.resolve(null)
    deleteImplementation = () => Promise.resolve()
    lookupTrackingCode.mockClear()
    deleteTrackedSubmission.mockClear()
  })

  test("retains the loaded result while typing and ignores an old rejection while a newer lookup is pending", async () => {
    const existingResult = createRequestResult("REQ-EXISTING")
    const oldLookup = createDeferred<TrackingResult | null>()
    const latestLookup = createDeferred<TrackingResult | null>()
    lookupImplementation = (code) => code === "REQ-OLD" ? oldLookup.promise : Promise.resolve(existingResult)
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result?.actions.setCode(" req-existing ")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    await flushAsync()
    runtime.rerender()
    expect(runtime.result?.state.result).toEqual(existingResult)

    runtime.result?.actions.beginEdit()
    runtime.result?.actions.openDelete()
    runtime.result?.actions.setCode(" req-old ")
    runtime.rerender()
    expect(runtime.result?.state.result).toEqual(existingResult)
    expect(runtime.result?.state.editing).toBe(true)
    expect(runtime.result?.state.deleteOpen).toBe(true)
    expect(runtime.result?.state.error).toBeNull()

    lookupImplementation = (code) => code === "REQ-OLD" ? oldLookup.promise : latestLookup.promise
    void runtime.result?.actions.lookup()
    runtime.rerender()
    runtime.result?.actions.setCode(" req-latest ")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    runtime.rerender()

    expect(lookupTrackingCode.mock.calls.map(([code]) => code)).toEqual(["REQ-EXISTING", "REQ-OLD", "REQ-LATEST"])

    oldLookup.reject(new Error("stale failure"))
    await flushAsync()
    runtime.rerender()
    expect(runtime.result?.state.result).toBeNull()
    expect(runtime.result?.state.error).toBeNull()
    expect(runtime.result?.state.loading).toBe(true)

    latestLookup.resolve(createRequestResult("REQ-LATEST"))
    await flushAsync()
    runtime.rerender()
    expect(runtime.result?.state.result?.trackingCode).toBe("REQ-LATEST")
    expect(runtime.result?.state.loading).toBe(false)
  })

  test("keeps the newest result when overlapping lookups resolve out of order", async () => {
    const firstLookup = createDeferred<TrackingResult | null>()
    const secondLookup = createDeferred<TrackingResult | null>()
    lookupImplementation = (code) => code === "REQ-FIRST" ? firstLookup.promise : secondLookup.promise
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result?.actions.setCode("req-first")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    runtime.rerender()
    runtime.result?.actions.setCode("req-second")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    runtime.rerender()

    secondLookup.resolve(createRequestResult("REQ-SECOND"))
    await flushAsync()
    runtime.rerender()
    expect(runtime.result?.state.result?.trackingCode).toBe("REQ-SECOND")
    expect(runtime.result?.state.loading).toBe(false)

    firstLookup.resolve(createRequestResult("REQ-FIRST"))
    await flushAsync()
    runtime.rerender()
    expect(runtime.result?.state.result?.trackingCode).toBe("REQ-SECOND")
    expect(runtime.result?.state.loading).toBe(false)
  })

  test("keeps saving to the active result while typing a different code", async () => {
    const originalResult = createRequestResult("REQ-ORIGINAL")
    const updatedResult = { ...originalResult, title: "Updated request" }
    lookupImplementation = () => Promise.resolve(originalResult)
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result?.actions.setCode("req-original")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    await flushAsync()
    runtime.rerender()

    runtime.result?.actions.beginEdit()
    runtime.rerender()
    runtime.result?.actions.setCode("req-next")
    runtime.rerender()
    runtime.result?.actions.handleSaved(updatedResult)
    runtime.rerender()

    expect(runtime.result?.state.result).toEqual(updatedResult)
    expect(runtime.result?.state.editing).toBe(false)
    expect(runtime.result?.state.code).toBe("req-next")
  })

  test.each(["cancel", "discard", "save", "save failed"] as const)("guards a dirty lookup change: %s", async (choice) => {
    const original = createRequestResult("REQ-ORIGINAL")
    const next = createRequestResult("REQ-NEXT")
    lookupImplementation = (code) => Promise.resolve(code === original.trackingCode ? original : next)
    const save = vi.fn(async (): Promise<boolean> => choice === "save")
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result!.actions.setCode(original.trackingCode)
    runtime.rerender()
    await runtime.result!.actions.lookup()
    runtime.rerender()
    runtime.result!.actions.beginEdit()
    runtime.rerender()
    runtime.result!.actions.registerEditorGuard({ isDirty: true, save })
    runtime.result!.actions.setCode(next.trackingCode)
    runtime.rerender()

    expect(runtime.result!.state.editing).toBe(true)
    expect(runtime.result!.state.result).toEqual(original)
    expect(lookupTrackingCode).toHaveBeenCalledTimes(1)
    await runtime.result!.actions.lookup()
    runtime.rerender()
    expect(runtime.result!.state.changePending).toBe(true)
    expect(lookupTrackingCode).toHaveBeenCalledTimes(1)

    if (choice === "cancel") runtime.result!.actions.cancelChange()
    else if (choice === "discard") runtime.result!.actions.discardAndContinue()
    else await runtime.result!.actions.saveAndContinue()
    await flushAsync()
    runtime.rerender()

    const proceeded = choice === "discard" || choice === "save"
    expect(runtime.result!.state.changePending).toBe(false)
    expect(runtime.result!.state.result).toEqual(proceeded ? next : original)
    expect(runtime.result!.state.editing).toBe(!proceeded)
    expect(lookupTrackingCode).toHaveBeenCalledTimes(proceeded ? 2 : 1)
    expect(save).toHaveBeenCalledTimes(choice.startsWith("save") ? 1 : 0)
  })

  test("ignores an old save callback after a new tracking result enters edit mode", async () => {
    const firstResult = createRequestResult("REQ-FIRST")
    const secondResult = createRequestResult("REQ-SECOND")
    const staleSavedResult = { ...firstResult, title: "Stale edit" }
    lookupImplementation = (code) => Promise.resolve(code === "REQ-FIRST" ? firstResult : secondResult)
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result?.actions.setCode("req-first")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    await flushAsync()
    runtime.rerender()
    runtime.result?.actions.beginEdit()
    runtime.rerender()
    const oldSaveCallback = runtime.result?.actions.handleSaved

    runtime.result?.actions.setCode("req-second")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    await flushAsync()
    runtime.rerender()
    runtime.result?.actions.beginEdit()
    runtime.rerender()
    oldSaveCallback?.(staleSavedResult)
    runtime.rerender()

    expect(runtime.result?.state.result).toEqual(secondResult)
    expect(runtime.result?.state.editing).toBe(true)
    expect(runtime.result?.state.notice).toBeNull()
  })

  test("ignores a save callback from a cancelled edit when the same result is edited again", async () => {
    const result = createRequestResult("REQ-EDIT")
    const staleSavedResult = { ...result, title: "Stale edit" }
    lookupImplementation = () => Promise.resolve(result)
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result?.actions.setCode("req-edit")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    await flushAsync()
    runtime.rerender()
    runtime.result?.actions.beginEdit()
    runtime.rerender()
    const oldSaveCallback = runtime.result?.actions.handleSaved

    runtime.result?.actions.cancelEdit()
    runtime.rerender()
    runtime.result?.actions.beginEdit()
    runtime.rerender()
    oldSaveCallback?.(staleSavedResult)
    runtime.rerender()

    expect(runtime.result?.state.result).toEqual(result)
    expect(runtime.result?.state.editing).toBe(true)
    expect(runtime.result?.state.notice).toBeNull()
  })

  test("preserves a newer lookup result when an earlier deletion finishes", async () => {
    const originalResult = createRequestResult("REQ-DELETE")
    const newerResult = createRequestResult("REQ-NEWER")
    const pendingDelete = createDeferred<void>()
    lookupImplementation = () => Promise.resolve(originalResult)
    deleteImplementation = () => pendingDelete.promise
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result?.actions.setCode("req-delete")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    await flushAsync()
    runtime.rerender()

    runtime.result?.actions.openDelete()
    runtime.rerender()
    void runtime.result?.actions.remove()
    runtime.rerender()

    lookupImplementation = () => Promise.resolve(newerResult)
    runtime.result?.actions.setCode("req-newer")
    runtime.rerender()
    void runtime.result?.actions.lookup()
    await flushAsync()
    runtime.rerender()

    expect(runtime.result?.state.result?.trackingCode).toBe("REQ-NEWER")
    pendingDelete.resolve()
    await flushAsync()
    runtime.rerender()

    expect(deleteTrackedSubmission).toHaveBeenCalledWith(originalResult)
    expect(runtime.result?.state.result?.trackingCode).toBe("REQ-NEWER")
    expect(runtime.result?.state.notice).toBeNull()
    expect(runtime.result?.state.deleting).toBe(false)
  })

  test("requires a new confirmation of the refreshed version after a stale delete", async () => {
    const original = createRequestResult("REQ-DELETE")
    const latest = { ...original, title: "Latest details", updatedAt: "2026-10-21T10:00:00Z" }
    lookupImplementation = () => Promise.resolve(original)
    deleteImplementation = () => Promise.reject(new TrackingSubmissionError("Changed elsewhere", 409))
    const runtime = new HookRuntime(useTrackingLookup)

    runtime.render(undefined)
    runtime.result!.actions.setCode(original.trackingCode)
    runtime.rerender()
    await runtime.result!.actions.lookup()
    runtime.rerender()
    runtime.result!.actions.openDelete()
    runtime.rerender()

    await runtime.result!.actions.remove()
    runtime.rerender()
    expect(runtime.result!.state.deleteRecovery).toBe("retry")
    expect(runtime.result!.state.deleteOpen).toBe(false)
    runtime.result!.actions.openDelete()
    runtime.rerender()
    expect(runtime.result!.state.deleteOpen).toBe(false)

    lookupImplementation = () => Promise.resolve(latest)
    await runtime.result!.actions.retryDeleteRefresh()
    runtime.rerender()
    expect(runtime.result!.state.result).toEqual(latest)
    expect(runtime.result!.state.deleteRecovery).toBe("review")
    await runtime.result!.actions.remove()
    expect(deleteTrackedSubmission).toHaveBeenCalledTimes(1)

    runtime.result!.actions.openDelete()
    runtime.rerender()
    runtime.result!.actions.closeDelete()
    runtime.rerender()
    await runtime.result!.actions.remove()
    expect(deleteTrackedSubmission).toHaveBeenCalledTimes(1)

    deleteImplementation = () => Promise.resolve()
    runtime.result!.actions.openDelete()
    runtime.rerender()
    await runtime.result!.actions.remove()
    runtime.rerender()
    expect(deleteTrackedSubmission.mock.calls).toEqual([[original], [latest]])
    expect(runtime.result!.state.result).toBeNull()
    expect(runtime.result!.state.notice).toBe("The submission has been deleted.")
  })

  test("refreshes an active edit in place and ignores refresh callbacks after cancellation", async () => {
    const original = createRequestResult("REQ-REFRESH")
    lookupImplementation = () => Promise.resolve(original)
    const runtime = new HookRuntime(useTrackingLookup)
    runtime.render(undefined)
    runtime.result!.actions.setCode(original.trackingCode)
    runtime.rerender()
    await runtime.result!.actions.lookup()
    runtime.rerender()
    runtime.result!.actions.beginEdit()
    runtime.rerender()
    const refresh = runtime.result!.actions.handleRefreshed
    const latest = { ...original, title: "Latest saved details", updatedAt: "2026-10-21T10:00:00Z" }
    refresh(latest)
    runtime.rerender()
    expect(runtime.result!.state.result).toEqual(latest)
    expect(runtime.result!.state.editing).toBe(true)
    runtime.result!.actions.cancelEdit()
    runtime.rerender()
    refresh({ ...latest, title: "Late result" })
    runtime.rerender()
    expect(runtime.result!.state.result).toEqual(latest)
    expect(runtime.result!.state.editing).toBe(false)
    runtime.unmount()
  })
})
