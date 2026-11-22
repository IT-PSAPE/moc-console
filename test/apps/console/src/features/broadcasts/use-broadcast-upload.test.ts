import * as React from "react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"
import type { BroadcastUploadSubmit } from "../../../../../../apps/console/src/features/broadcasts/broadcast-editor-types"

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void }
type UploadHook = typeof import("../../../../../../apps/console/src/features/broadcasts/use-broadcast-upload").useBroadcastUpload

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((nextResolve) => { resolve = nextResolve })
  return { promise, resolve }
}

const toast = vi.fn()
const discardAttempt = vi.fn(async () => undefined)
let attemptId = 0
let checkFiles: (files: File[], kind: "audio" | "video") => Promise<{ acceptedFiles: File[]; rejections: [] }>

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("@moc/ui/components/feedback/feedback-provider", () => ({ useFeedback: () => ({ toast }) }))
vi.doMock("../../../../../../apps/console/src/features/broadcasts/broadcast-file-check", () => ({
  checkBroadcastFiles(files: File[], kind: "audio" | "video") { return checkFiles(files, kind) },
}))

vi.doMock("../../../../../../apps/console/src/data/mutate-broadcasts", () => ({
  createBroadcastAttempt: () => ({ id: String(++attemptId), uploads: [] }),
  discardBroadcastAttempt: (...args: unknown[]) => discardAttempt(...args),
}))

const { useBroadcastUpload } = await import("../../../../../../apps/console/src/features/broadcasts/use-broadcast-upload") as { useBroadcastUpload: UploadHook }

const broadcast = { id: "broadcast-id", kind: "audio" } as Parameters<UploadHook>[0]["broadcast"]
const filePartition = (file: File) => ({ acceptedFiles: [file], rejections: [] })

describe("useBroadcastUpload", () => {
  beforeEach(() => {
    checkFiles = async (files) => ({ acceptedFiles: files, rejections: [] })
    toast.mockReset()
    discardAttempt.mockClear()
    attemptId = 0
  })

  afterEach(() => vi.restoreAllMocks())

  test("canceling a pending check invalidates its result before the dialog is reopened", async () => {
    const pending = deferred<{ acceptedFiles: File[]; rejections: [] }>()
    checkFiles = () => pending.promise
    const onOpenChange = vi.fn()
    const onSubmit = vi.fn(async () => undefined)
    const runtime = new HookRuntime((props: { open: boolean }) => useBroadcastUpload({ broadcast, open: props.open, onOpenChange, onSubmit }))
    let hook = runtime.render({ open: true })
    const file = new File(["audio"], "track.mp3", { type: "audio/mpeg" })
    const adding = hook.actions.addFiles(filePartition(file))
    hook = runtime.rerender()
    expect(hook.state.isChecking).toBe(true)

    hook.actions.cancel()
    runtime.render({ open: false })
    runtime.render({ open: true })
    pending.resolve({ acceptedFiles: [file], rejections: [] })
    await adding
    hook = runtime.rerender()

    expect(hook.state.items).toEqual([])
    expect(hook.state.isChecking).toBe(false)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test("keeps selected files staged until Save invokes the upload submit callback", async () => {
    const onOpenChange = vi.fn()
    const onSubmit = vi.fn(async () => undefined)
    const runtime = new HookRuntime((props: { open: boolean }) => useBroadcastUpload({ broadcast, open: props.open, onOpenChange, onSubmit }))
    let hook = runtime.render({ open: true })
    const file = new File(["audio"], "track.mp3", { type: "audio/mpeg" })
    await hook.actions.addFiles(filePartition(file))
    hook = runtime.rerender()

    expect(hook.state.items.map((item) => item.file)).toEqual([file])
    expect(onSubmit).not.toHaveBeenCalled()

    await hook.actions.submit()

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ items: [expect.objectContaining({ file, status: "queued" })] }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  test("unmount cancels submission without late close or success effects", async () => {
    let resolve: () => void = () => undefined
    let signal: AbortSignal | undefined
    const pending = new Promise<void>((next) => { resolve = next })
    const onOpenChange = vi.fn()
    const onSubmit = vi.fn(async (params: BroadcastUploadSubmit) => { signal = params.signal; await pending })
    const runtime = new HookRuntime((props: { open: boolean }) => useBroadcastUpload({ broadcast, open: props.open, onOpenChange, onSubmit }))
    let hook = runtime.render({ open: true })
    await hook.actions.addFiles(filePartition(new File(['audio'], 'track.mp3', { type: 'audio/mpeg' })))
    hook = runtime.rerender()
    const submitting = hook.actions.submit()
    expect(signal).toHaveProperty('aborted', false)
    runtime.unmount()
    expect(signal).toHaveProperty('aborted', true)
    resolve()
    await submitting
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })
})


test("failed uploads retain their files and attempt for a normal footer retry, with no error toast", async () => {
  const onOpenChange = vi.fn()
  const onSubmit = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined)
  const runtime = new HookRuntime((props: { open: boolean }) => useBroadcastUpload({ broadcast, open: props.open, onOpenChange, onSubmit }))
  runtime.render({ open: true })
  const file = new File(['audio'], 'track.mp3', { type: 'audio/mpeg' })
  await runtime.rerender().actions.addFiles(filePartition(file))
  await runtime.rerender().actions.submit()
  expect(runtime.rerender().state).toMatchObject({ isSubmitting: false, isLocked: false, saveError: { title: "Couldn't upload files", description: 'Offline' } })
  expect(runtime.rerender().state.items[0].file).toBe(file)
  expect(toast).not.toHaveBeenCalled()
  const first = onSubmit.mock.calls[0][0] as BroadcastUploadSubmit
  await runtime.rerender().actions.submit()
  const second = onSubmit.mock.calls[1][0] as BroadcastUploadSubmit
  expect(second.attempt).toBe(first.attempt)
  expect(second.items[0].key).toBe(first.items[0].key)
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
  runtime.unmount()
})

test("late upload status cannot contaminate the next open form", async () => {
  const onOpenChange = vi.fn()
  const onSubmit = vi.fn().mockRejectedValueOnce(new Error('Offline'))
  const runtime = new HookRuntime((props: { open: boolean }) => useBroadcastUpload({ broadcast, open: props.open, onOpenChange, onSubmit }))
  runtime.render({ open: true })
  await runtime.rerender().actions.addFiles(filePartition(new File(['audio'], 'first.mp3', { type: 'audio/mpeg' })))
  await runtime.rerender().actions.submit()
  const first = onSubmit.mock.calls[0][0] as BroadcastUploadSubmit
  runtime.render({ open: false })
  runtime.render({ open: true })
  first.onUploadStatusChange(first.items[0].key, 'complete')
  expect(runtime.rerender().state.items).toEqual([])
  expect(runtime.rerender().state.saveError).toBeNull()
  runtime.unmount()
})
