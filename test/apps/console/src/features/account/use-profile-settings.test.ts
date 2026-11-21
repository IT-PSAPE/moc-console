import * as React from "react"
import { beforeEach, expect, test, vi } from "vitest"
import type { EditableUserProfileFields } from "../../../../../../apps/console/src/data/fetch-users"
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"
import { deferred, settle } from "../../../../../helpers/async"

const uploadUserAvatar = vi.fn<(id: string, blob: Blob, signal?: AbortSignal) => Promise<string>>()
const removeUserAvatar = vi.fn<(id: string) => Promise<void>>()
const updateUserProfile = vi.fn<(id: string, fields: EditableUserProfileFields) => Promise<void>>()
const refreshProfile = vi.fn()
const toast = vi.fn()
const originalProfile = { id: "user", name: "Test", surname: "User", currentDuty: "Camera", statusMessage: "Ready" }
let profile = originalProfile

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("@moc/ui/components/feedback/feedback-provider", () => ({ useFeedback: () => ({ toast }) }))
vi.doMock("../../../../../../apps/console/src/lib/auth-context", () => ({ useAuth: () => ({ profile, refreshProfile }) }))
vi.doMock("../../../../../../apps/console/src/data/fetch-users", () => ({ uploadUserAvatar, removeUserAvatar, updateUserProfile }))
const { useProfileSettings } = await import("../../../../../../apps/console/src/features/account/use-profile-settings")

function expectFailureFeedback(action: "save" | "removeAvatar", hook: ReturnType<typeof useProfileSettings>): void {
  if (action === "save") {
    expect(hook.state.saveError).toEqual({ title: "Could not update profile", description: "Offline" })
    expect(toast).not.toHaveBeenCalled()
  } else expect(toast).toHaveBeenCalledWith({ title: "Could not remove photo", description: "Offline", variant: "error" })
}

beforeEach(() => {
  vi.resetAllMocks()
  profile = originalProfile
})

test.each(["uploadAvatar", "removeAvatar"] as const)("%s refresh preserves dirty text fields and adopts untouched remote fields", async (action) => {
  refreshProfile.mockImplementationOnce(async () => {
    profile = { ...profile, name: "Remote name", surname: "Remote surname", currentDuty: "Remote duty", statusMessage: "Remote status" }
  })
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setName("Draft name")
  runtime.rerender().actions.setDuty("Draft duty")
  if (action === "uploadAvatar") await runtime.rerender().actions.uploadAvatar(new Blob(["image"]))
  else await runtime.rerender().actions.removeAvatar()
  runtime.rerender()
  const refreshed = runtime.rerender()
  expect(refreshed.state).toMatchObject({ name: "Draft name", surname: "Remote surname", duty: "Draft duty", status: "Remote status" })
  expect(refreshed.meta.canSave).toBe(true)
  refreshed.actions.requestClose()
  expect(runtime.rerender().state.discardChangesOpen).toBe(true)
  refreshed.actions.close()
  expect(runtime.rerender().state).toMatchObject({ name: "Remote name", surname: "Remote surname", duty: "Remote duty", status: "Remote status", discardChangesOpen: false })
  runtime.unmount()
})

test("repeated refreshes preserve dirty surname and status fields while clean fields stay current", () => {
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setSurname("Draft surname")
  runtime.rerender().actions.setStatus("Draft status")
  for (const name of ["First remote name", "Second remote name"]) {
    profile = { ...profile, name, surname: "Remote surname", statusMessage: "Remote status" }
    runtime.rerender()
    expect(runtime.rerender().state).toMatchObject({ name, surname: "Draft surname", status: "Draft status" })
  }
  runtime.unmount()
})

test.each(["reopen", "user change"])("%s initializes authoritative fields and clears obsolete nested dialogs", (scope) => {
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setName("Abandoned draft")
  runtime.rerender().actions.requestClose()
  runtime.rerender().actions.openRemoveAvatar()
  if (scope === "reopen") runtime.render(false)
  profile = { ...profile, id: scope === "reopen" ? "user" : "other-user", name: "Latest name", surname: "Latest surname", currentDuty: "Latest duty", statusMessage: "Latest status" }
  runtime.render(true)
  expect(runtime.rerender().state).toMatchObject({ name: "Latest name", surname: "Latest surname", duty: "Latest duty", status: "Latest status", removeAvatarOpen: false, discardChangesOpen: false, isSaving: false, isUploadingAvatar: false })
  expect(runtime.rerender().meta.canSave).toBe(false)
  runtime.unmount()
})

test.each(["save", "removeAvatar"] as const)("a failed %s keeps the draft retryable and reports the failure", async (action) => {
  const request = action === "save" ? updateUserProfile : removeUserAvatar
  request.mockRejectedValueOnce(new Error("Offline"))
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange }))
  runtime.render(true)
  runtime.rerender().actions.setName("Unsaved name")
  runtime.rerender().actions.openRemoveAvatar()
  await runtime.rerender().actions[action]()
  expect(runtime.rerender().state).toMatchObject({ name: "Unsaved name", removeAvatarOpen: true, isSaving: false, isUploadingAvatar: false })
  expect(runtime.rerender().meta.canSave).toBe(true)
  expectFailureFeedback(action, runtime.rerender())
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(refreshProfile).not.toHaveBeenCalled()
  runtime.unmount()
})

test.each(["save", "removeAvatar"] as const)("a late %s cannot affect an operation in a reopened form", async (action) => {
  const firstPending = deferred<void>()
  const secondPending = deferred<void>()
  const request = action === "save" ? updateUserProfile : removeUserAvatar
  request.mockReturnValueOnce(firstPending.promise).mockReturnValueOnce(secondPending.promise)
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange }))
  runtime.render(true)
  runtime.rerender().actions.setName("Old draft")
  const first = runtime.rerender().actions[action]()
  runtime.render(false)
  runtime.render(true)
  runtime.rerender().actions.setName("New draft")
  runtime.rerender().actions.openRemoveAvatar()
  const second = runtime.rerender().actions[action]()
  firstPending.resolve()
  await first
  expect(runtime.rerender().state).toMatchObject({ name: "New draft", removeAvatarOpen: true, isSaving: action === "save", isUploadingAvatar: action === "removeAvatar" })
  expect(refreshProfile).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
  expect(onOpenChange).not.toHaveBeenCalled()
  secondPending.resolve()
  await second
  expect(refreshProfile).toHaveBeenCalledOnce()
  expect(toast).toHaveBeenCalledWith({ title: action === "save" ? "Profile updated" : "Photo removed", variant: "success" })
  expect(runtime.rerender().state).toMatchObject({ isSaving: false, isUploadingAvatar: false })
  if (action === "save") expect(onOpenChange).toHaveBeenCalledWith(false)
  else expect(runtime.rerender().state.removeAvatarOpen).toBe(false)
  runtime.unmount()
})

test.each(["save", "removeAvatar"] as const)("a %s finishing its refresh after a user change cannot close or clear the new form", async (action) => {
  const pending = deferred<void>()
  refreshProfile.mockReturnValueOnce(pending.promise)
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange }))
  runtime.render(true)
  runtime.rerender().actions.setName("Old draft")
  const saving = runtime.rerender().actions[action]()
  await settle()
  expect(refreshProfile).toHaveBeenCalledOnce()
  profile = { ...profile, id: "other-user", name: "Other user" }
  runtime.rerender()
  runtime.rerender().actions.setName("New user draft")
  runtime.rerender().actions.openRemoveAvatar()
  pending.resolve()
  await saving
  expect(runtime.rerender().state).toMatchObject({ name: "New user draft", removeAvatarOpen: true })
  expect(toast).not.toHaveBeenCalled()
  expect(onOpenChange).not.toHaveBeenCalled()
  runtime.unmount()
})

test.each(["save", "removeAvatar"] as const)("a %s failure after unmount is ignored", async (action) => {
  const pending = deferred<void>()
  const request = action === "save" ? updateUserProfile : removeUserAvatar
  request.mockImplementationOnce(async () => { await pending.promise; throw new Error("Old failure") })
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setName("Old draft")
  const saving = runtime.rerender().actions[action]()
  runtime.unmount()
  pending.resolve()
  await saving
  expect(refreshProfile).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
})

test.each(["save", "removeAvatar"] as const)("%s failure retains a retryable draft and confirmation state", async (action) => {
  const request = action === "save" ? updateUserProfile : removeUserAvatar
  request.mockRejectedValueOnce(new Error("Offline"))
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange }))
  runtime.render(true)
  runtime.rerender().actions.setName("Retryable draft")
  runtime.rerender().actions.openRemoveAvatar()
  runtime.rerender().actions.requestClose()
  await runtime.rerender().actions[action]()
  expect(runtime.rerender().state).toMatchObject({ name: "Retryable draft", isSaving: false, isUploadingAvatar: false, removeAvatarOpen: true, discardChangesOpen: true })
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(refreshProfile).not.toHaveBeenCalled()
  expectFailureFeedback(action, runtime.rerender())
  await runtime.rerender().actions[action]()
  expect(request).toHaveBeenCalledTimes(2)
  expect(refreshProfile).toHaveBeenCalledOnce()
  expect(runtime.rerender().state.saveError).toBe(null)
  runtime.unmount()
})

test.each(["reopen", "user change"])("%s clears a previous inline profile save error", async (scope) => {
  updateUserProfile.mockRejectedValueOnce(new Error("Offline"))
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setName("Retryable draft")
  await runtime.rerender().actions.save()
  expect(runtime.rerender().state.saveError?.description).toBe("Offline")
  if (scope === "reopen") {
    runtime.rerender().actions.close()
    runtime.render(false)
  } else profile = { ...profile, id: "other-user" }
  runtime.render(true)
  expect(runtime.rerender().state.saveError).toBe(null)
  runtime.unmount()
})

test("closing before the controlled open prop changes invalidates a pending save's feedback", async () => {
  const pending = deferred<void>()
  updateUserProfile.mockReturnValueOnce(pending.promise)
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange }))
  runtime.render(true)
  runtime.rerender().actions.setName("Old draft")
  const saving = runtime.rerender().actions.save()
  runtime.rerender().actions.close()
  pending.resolve()
  await saving
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
  expect(runtime.rerender().state.saveError).toBe(null)
  expect(toast).not.toHaveBeenCalled()
  expect(refreshProfile).not.toHaveBeenCalled()
  runtime.unmount()
})

test.each(["save", "removeAvatar"] as const)("rapid repeated %s actions start one request", async (action) => {
  const pending = deferred<void>()
  const request = action === "save" ? updateUserProfile : removeUserAvatar
  request.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setName("Draft")
  const actions = runtime.rerender().actions
  const saving = actions[action]()
  await actions[action]()
  expect(request).toHaveBeenCalledOnce()
  pending.resolve()
  await saving
  runtime.unmount()
})

test("saving sends normalized draft fields and closes only after refresh succeeds", async () => {
  const pending = deferred<void>()
  refreshProfile.mockReturnValueOnce(pending.promise)
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange }))
  runtime.render(true)
  const actions = runtime.rerender().actions
  actions.setName("  New name  ")
  actions.setSurname("  New surname ")
  actions.setDuty("   ")
  actions.setStatus("  New status  ")
  const saving = runtime.rerender().actions.save()
  await settle()
  expect(updateUserProfile).toHaveBeenCalledWith("user", { name: "New name", surname: "New surname", current_duty: null, status_message: "New status" })
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(runtime.rerender().state.isSaving).toBe(true)
  pending.resolve()
  await saving
  expect(onOpenChange).toHaveBeenCalledWith(false)
  expect(runtime.rerender().state.isSaving).toBe(false)
  runtime.unmount()
})

test.each(["close", "unmount"])("%s cancels an avatar upload and ignores its late result", async (action) => {
  let resolve: (value: string) => void = () => undefined
  uploadUserAvatar.mockReturnValue(new Promise((next) => { resolve = next }))
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  const hook = runtime.render(true)
  const uploading = hook.actions.uploadAvatar(new Blob(["image"]))
  const signal = uploadUserAvatar.mock.calls[0]?.[2]
  expect(signal?.aborted).toBe(false)
  if (action === "close") runtime.render(false)
  else runtime.unmount()
  expect(signal?.aborted).toBe(true)

  resolve("/api/storage/avatars/user/image.png")
  await uploading

  expect(refreshProfile).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
  if (action === "close") {
    expect(runtime.rerender().state.isUploadingAvatar).toBe(false)
    runtime.unmount()
  }
})

test("a repeated avatar upload cannot start a concurrent request", async () => {
  let resolve: (value: string) => void = () => undefined
  uploadUserAvatar.mockReturnValue(new Promise((next) => { resolve = next }))
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  const hook = runtime.render(true)
  const uploading = hook.actions.uploadAvatar(new Blob(["image"]))
  await hook.actions.uploadAvatar(new Blob(["another image"]))
  expect(uploadUserAvatar).toHaveBeenCalledOnce()
  resolve("/api/storage/avatars/user/image.png")
  await uploading
  expect(refreshProfile).toHaveBeenCalledOnce()
  expect(toast).toHaveBeenCalledWith({ title: "Photo updated", variant: "success" })
  expect(runtime.rerender().state.isUploadingAvatar).toBe(false)
  runtime.unmount()
})

test("canceling the crop aborts its upload and a late result cannot affect a replacement upload", async () => {
  let resolveFirst: (value: string) => void = () => undefined
  let resolveSecond: (value: string) => void = () => undefined
  uploadUserAvatar.mockReturnValueOnce(new Promise((next) => { resolveFirst = next }))
  uploadUserAvatar.mockReturnValueOnce(new Promise((next) => { resolveSecond = next }))
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  const first = runtime.rerender().actions.uploadAvatar(new Blob(["first image"]))
  const signal = uploadUserAvatar.mock.calls[0]?.[2]
  expect(runtime.rerender().state.isUploadingAvatar).toBe(true)

  runtime.rerender().actions.cancelAvatarCrop()
  expect(signal?.aborted).toBe(true)
  expect(runtime.rerender().state.isUploadingAvatar).toBe(false)
  const second = runtime.rerender().actions.uploadAvatar(new Blob(["replacement image"]))
  expect(uploadUserAvatar).toHaveBeenCalledTimes(2)

  resolveFirst("/api/storage/avatars/user/first.png")
  await first
  expect(runtime.rerender().state.isUploadingAvatar).toBe(true)
  expect(refreshProfile).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()

  resolveSecond("/api/storage/avatars/user/replacement.png")
  await second
  expect(refreshProfile).toHaveBeenCalledOnce()
  expect(toast).toHaveBeenCalledOnce()
  expect(runtime.rerender().state.isUploadingAvatar).toBe(false)
  runtime.unmount()
})


test("pending profile save locks stale text setters until its submitted draft settles", async () => {
  const pending = deferred<void>()
  updateUserProfile.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setName("Submitted A")
  const actions = runtime.rerender().actions
  const saving = actions.save()
  actions.setName("Rejected B")
  actions.setSurname("Rejected surname")
  actions.setDuty("Rejected duty")
  actions.setStatus("Rejected status")
  expect(runtime.rerender().state).toMatchObject({ name: "Submitted A", surname: originalProfile.surname, duty: originalProfile.currentDuty, status: originalProfile.statusMessage })
  pending.resolve()
  await saving
  runtime.unmount()
})

test("photo upload failures retain the crop and text draft with scoped inline feedback for retry", async () => {
  uploadUserAvatar.mockRejectedValueOnce(new Error("Offline"))
  const runtime = new HookRuntime((open: boolean) => useProfileSettings({ open, onOpenChange: vi.fn() }))
  runtime.render(true)
  runtime.rerender().actions.setName("Retained name")
  await runtime.rerender().actions.uploadAvatar(new Blob(["photo"]))
  expect(runtime.rerender().state).toMatchObject({ name: "Retained name", avatarError: { title: "Could not upload photo", description: "Offline" }, isUploadingAvatar: false })
  expect(toast).not.toHaveBeenCalled()
  await runtime.rerender().actions.uploadAvatar(new Blob(["photo"]))
  expect(uploadUserAvatar).toHaveBeenCalledTimes(2)
  expect(runtime.rerender().state.avatarError).toBe(null)
  runtime.unmount()
})
