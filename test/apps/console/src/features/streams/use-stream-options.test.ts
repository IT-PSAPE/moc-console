import * as React from "react"
import { beforeEach, expect, test, vi } from "vitest"
import type { YouTubeCategory, YouTubePlaylist } from "@moc/types/streams/stream"
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"
import { ProviderCreateOutcomeError } from "../../../../../../apps/console/src/data/provider-create-attempt"
import { ProviderCreateValidationError } from "../../../../../../apps/console/src/utils/provider-create-validation"
import { ProviderRequestError } from "../../../../../../apps/console/src/lib/provider-request-error"

const retryCategories = vi.fn()
const retryPlaylists = vi.fn()
let categories: YouTubeCategory[] = []
let playlists: YouTubePlaylist[] = []
let error: Error | null = null
vi.doMock("@moc/ui/components/feedback/feedback-provider", () => ({ useFeedback: () => ({ toast: vi.fn() }) }))
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("../../../../../../apps/console/src/lib/workspace-context", () => ({ useWorkspace: () => ({ currentWorkspaceId: "workspace" }) }))
vi.doMock("../../../../../../apps/console/src/lib/auth-context", () => ({ useAuth: () => ({ user: { id: "user" } }) }))
vi.doMock("../../../../../../apps/console/src/features/streams/streams-provider", () => ({ useStreams: () => ({ state: { youtubeConnection: { channelId: "channel" } } }) }))
vi.doMock("../../../../../../apps/console/src/data/fetch-streams", () => ({ fetchCategories: vi.fn(), fetchPlaylists: vi.fn() }))
vi.doMock("../../../../../../apps/console/src/hooks/use-workspace-resource", () => ({ useWorkspaceResource: ({ resource }: { resource: string }) => ({
  data: resource.startsWith("youtube-categories") ? categories : playlists, error, refreshError: null, isLoading: false, isFetching: false,
  hasData: resource.startsWith("youtube-categories") ? categories.length > 0 : playlists.length > 0,
  load: resource.startsWith("youtube-categories") ? retryCategories : retryPlaylists,
}) }))
const { useStreamForm } = await import("../../../../../../apps/console/src/features/streams/use-stream-form")

beforeEach(() => { vi.clearAllMocks(); categories = []; playlists = []; error = null })

test("inline option errors and retries retain the draft and saved selections instead of presenting false None values", () => {
  error = new Error("Network unavailable")
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: vi.fn(), onSubmit: vi.fn() }))
  runtime.render(undefined)
  runtime.rerender().actions.update("title", "Keep this unsaved title")
  runtime.rerender().actions.update("categoryId", "saved-category")
  runtime.rerender().actions.update("playlistId", "saved-playlist")
  const failed = runtime.rerender()
  expect(failed.state.options.categories).toMatchObject({ disabled: true, error: "Try again to load categories." })
  expect(failed.state.options.categories.items).toContainEqual({ value: "saved-category", label: "Saved category (saved-category)" })
  expect(failed.state.options.playlists.items).toContainEqual({ value: "saved-playlist", label: "Saved playlist (saved-playlist)" })
  failed.state.options.categories.retry()
  failed.state.options.playlists.retry()
  expect(retryCategories).toHaveBeenCalledWith(true)
  expect(retryPlaylists).toHaveBeenCalledWith(true)
  error = null
  categories = [{ id: "saved-category", title: "Actual category" }]
  playlists = [{ id: "saved-playlist", title: "Actual playlist", itemCount: 1 }]
  const recovered = runtime.rerender()
  expect(recovered.state).toMatchObject({ title: "Keep this unsaved title", categoryId: "saved-category", playlistId: "saved-playlist" })
  expect(recovered.state.options.categories).toMatchObject({ disabled: false, error: null })
  expect(recovered.state.options.categories.items).toContainEqual({ value: "saved-category", label: "Actual category" })
  runtime.unmount()
})

test("a missing provider grant gives a persistent reconnect explanation beside the affected options", () => {
  error = new ProviderRequestError("Reconnect YouTube", "reauth_required", 401)
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: vi.fn(), onSubmit: vi.fn() }))
  runtime.render(undefined)
  expect(runtime.rerender().state.options.categories.error).toBe("Reconnect YouTube in Settings to load categories.")
  runtime.unmount()
})


test("an untitled submit reports the missing title inline and never reaches the provider", async () => {
  const submit = vi.fn()
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: vi.fn(), onSubmit: submit }))
  runtime.render(undefined)
  expect(runtime.rerender().state.titleError).toBeUndefined()
  await runtime.rerender().actions.handleSubmit()
  expect(submit).not.toHaveBeenCalled()
  expect(runtime.rerender().state.titleError).toBe("Enter a title.")
  runtime.rerender().actions.update("title", "Sunday service")
  expect(runtime.rerender().state.titleError).toBeUndefined()
  runtime.unmount()
})

test("submission failures stay inline, retain the draft, and allow a normal retry", async () => {
  const submit = vi.fn().mockRejectedValueOnce(new Error("Offline"))
  const close = vi.fn()
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: close, onSubmit: submit }))
  runtime.render(undefined)
  runtime.rerender().actions.update('title', "Retained stream")
  await expect(runtime.rerender().actions.handleSubmit()).resolves.toBeUndefined()
  expect(runtime.rerender().state).toMatchObject({ title: "Retained stream", isSubmitting: false, saveError: { title: "Couldn't create stream", description: "Offline" } })
  expect(close).not.toHaveBeenCalled()
  await runtime.rerender().actions.handleSubmit()
  expect(submit).toHaveBeenCalledTimes(2)
  expect(close).toHaveBeenCalledWith(false)
  runtime.unmount()
})

test("pending stream submission rejects changes from stale action handlers", async () => {
  let release: () => void = () => undefined
  const submit = vi.fn(() => new Promise<void>(resolve => { release = resolve }))
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: vi.fn(), onSubmit: submit }))
  runtime.render(undefined)
  runtime.rerender().actions.update('title', "Submitted A")
  const actions = runtime.rerender().actions
  const pending = actions.handleSubmit()
  actions.update('title', "Rejected B")
  actions.update('description', "Rejected description")
  actions.update('categoryId', "20")
  actions.update('notifyDestinations', [])
  actions.update('tagInput', "Rejected tag")
  expect(runtime.rerender().state).toMatchObject({ title: "Submitted A", description: "", categoryId: null, tagInput: "", isSubmitting: true })
  release()
  await pending
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ title: "Submitted A" }))
  runtime.unmount()
})


test("a provider failure shows its message, keeps Create available, and resumes the same saved creation after reopening", async () => {
  const ids: string[] = []
  const submit = vi.fn(async (params: import("../../../../../../apps/console/src/features/streams/use-stream-form").StreamFormData) => {
    ids.push(params.createAttempt!.id)
    params.createAttempt!.stage = "unconfirmed"
    throw new ProviderCreateOutcomeError("YouTube did not answer.", params.createAttempt!)
  })
  const runtime = new HookRuntime((open: boolean) => useStreamForm({ open, onOpenChange: vi.fn(), onSubmit: submit }))
  runtime.render(true)
  runtime.rerender().actions.update('title', "Possibly created")
  await runtime.rerender().actions.handleSubmit()
  expect(runtime.rerender().meta.canSubmit).toBe(true)
  expect(runtime.rerender().state.saveError).toMatchObject({ title: "Couldn't create stream", description: "YouTube did not answer." })
  runtime.render(false)
  runtime.render(true)
  runtime.rerender().actions.update('title', "Try again")
  await runtime.rerender().actions.handleSubmit()
  expect(submit).toHaveBeenCalledTimes(2)
  expect(ids[0]).toBe(ids[1])
  runtime.unmount()
})

test('known provider IDs retain the same form attempt on ordinary local-commit retry', async () => {
  const ids: string[] = []
  const submit = vi.fn(async (params: import('../../../../../../apps/console/src/features/streams/use-stream-form').StreamFormData) => {
    const attempt = params.createAttempt!
    ids.push(attempt.id)
    if (ids.length === 1) {
      attempt.stage = 'persisting'
      attempt.remoteIds.broadcastId = 'existing-provider-broadcast'
      throw new ProviderCreateOutcomeError('The local save needs retry', attempt)
    }
    attempt.stage = 'complete'
  })
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: vi.fn(), onSubmit: submit }))
  runtime.render(undefined)
  runtime.rerender().actions.update('title', 'Retained created stream')
  await runtime.rerender().actions.handleSubmit()
  expect(runtime.rerender().meta.canSubmit).toBe(true)
  await runtime.rerender().actions.handleSubmit()
  expect(ids).toHaveLength(2)
  expect(ids[0]).toBe(ids[1])
  runtime.unmount()
})

test("a past start time or a title with brackets is caught before anything is sent, per field, and clears on edit", async () => {
  const submit = vi.fn()
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: vi.fn(), onSubmit: submit }))
  runtime.render(undefined)
  runtime.rerender().actions.update("title", "Bad <title>")
  runtime.rerender().actions.update("scheduledStartTime", "2020-01-01T09:00")
  await runtime.rerender().actions.handleSubmit()
  expect(submit).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ titleError: "Remove < and > from the title.", startTimeError: "Choose a future start time.", saveError: null })
  expect(runtime.rerender().meta.canSubmit).toBe(true)
  runtime.rerender().actions.update("title", "Fine title")
  runtime.rerender().actions.update("scheduledStartTime", "2099-01-01T09:00")
  expect(runtime.rerender().state).toMatchObject({ titleError: undefined, startTimeError: undefined })
  await runtime.rerender().actions.handleSubmit()
  expect(submit).toHaveBeenCalledOnce()
  runtime.unmount()
})

test("description and tag problems are reported under their fields", async () => {
  const submit = vi.fn()
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange: vi.fn(), onSubmit: submit }))
  runtime.render(undefined)
  runtime.rerender().actions.update("title", "Service")
  runtime.rerender().actions.update("description", "x".repeat(5001))
  for (let index = 0; index < 60; index++) {
    runtime.rerender().actions.update("tagInput", `tag-number-${index}`)
    runtime.rerender().actions.handleTagInputBlur()
  }
  await runtime.rerender().actions.handleSubmit()
  expect(submit).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ descriptionError: "Use a shorter description.", tagsError: "Use fewer tags." })
  runtime.unmount()
})

test("a validation rejection from the save lands on its field, not as a save error, and the form stays open", async () => {
  const submit = vi.fn().mockRejectedValue(new ProviderCreateValidationError([{ field: "scheduledStartTime", message: "Choose a future start time." }]))
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime(() => useStreamForm({ open: true, onOpenChange, onSubmit: submit }))
  runtime.render(undefined)
  runtime.rerender().actions.update("title", "Service")
  await runtime.rerender().actions.handleSubmit()
  expect(submit).toHaveBeenCalledOnce()
  expect(runtime.rerender().state).toMatchObject({ startTimeError: "Choose a future start time.", saveError: null })
  expect(onOpenChange).not.toHaveBeenCalled()
  runtime.unmount()
})
