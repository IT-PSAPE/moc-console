import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../helpers/async'
import { EditableConflictError } from '../../../../../apps/console/src/utils/editable-conflict-error'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))

const { useEditableStore } = await import('../../../../../apps/console/src/hooks/use-editable-store')

type RecordValue = { id: string; location: string; status: string; updatedAt: string }
const original: RecordValue = { id: 'equipment-a', location: 'Store', status: 'available', updatedAt: 'old' }

function createStore(persist: (value: RecordValue) => Promise<RecordValue>) {
  let initialValue = original
  const sync = vi.fn((value: RecordValue) => { initialValue = value })
  let scope: string | undefined
  const runtime = new HookRuntime(() => useEditableStore(initialValue, { persist, sync, scope, errorMessage: 'Save failed' }))
  return { runtime, sync, replace: (value: RecordValue, nextScope?: string) => { initialValue = value; scope = nextScope } }
}

test('a successful save keeps edits made while pending and applies server fields', async () => {
  const pending = deferred<RecordValue>()
  const persist = vi.fn().mockReturnValue(pending.promise)
  const { runtime } = createStore(persist)
  runtime.render().actions.updateField('location', 'Submitted')
  const saving = runtime.rerender().actions.save()
  await settle()
  expect(runtime.rerender().state.isSaving).toBe(true)
  runtime.rerender().actions.updateField('location', 'Edited while saving')
  runtime.rerender().actions.updateField('status', 'maintenance')
  runtime.rerender()

  const persisted = { ...original, location: 'Submitted', updatedAt: 'server time' }
  pending.resolve(persisted)
  await saving

  const result = runtime.rerender()
  expect(result.state.original).toEqual(persisted)
  expect(result.state.draft).toEqual({ ...persisted, location: 'Edited while saving', status: 'maintenance' })
  expect(result.state.isDirty).toBe(true)
  expect(result.state.isSaving).toBe(false)
  runtime.unmount()
})

test('unchanged submitted fields receive normalized server values and clear dirty state', async () => {
  const persisted = { ...original, location: 'Server normalized' }
  const { runtime, replace } = createStore(async () => persisted)
  runtime.render().actions.updateField('location', 'Submitted')
  await runtime.rerender().actions.save()
  expect(runtime.rerender().state.draft).toEqual(persisted)
  expect(runtime.rerender().state.isDirty).toBe(false)
  const refreshed = { ...persisted, location: 'Refreshed after saving' }
  replace(refreshed)
  runtime.rerender()
  expect(runtime.rerender().state.draft).toEqual(refreshed)
  expect(runtime.rerender().state.isDirty).toBe(false)
  runtime.unmount()
})

test('reverting to the original value during a save cannot reconcile from optimistic props', async () => {
  const pending = deferred<RecordValue>()
  const { runtime } = createStore(() => pending.promise)
  runtime.render().actions.updateField('location', 'Submitted')
  const saving = runtime.rerender().actions.save()
  await settle()
  runtime.rerender().actions.updateField('location', original.location)
  runtime.rerender()
  expect(runtime.rerender().state.draft).toEqual(original)
  expect(runtime.rerender().state.isSaving).toBe(true)

  const persisted = { ...original, location: 'Submitted', updatedAt: 'server time' }
  pending.resolve(persisted)
  await saving
  const result = runtime.rerender()
  expect(result.state.original).toEqual(persisted)
  expect(result.state.draft).toEqual({ ...original, updatedAt: 'server time' })
  expect(result.state.isDirty).toBe(true)
  expect(result.state.isSaving).toBe(false)
  runtime.unmount()
})

test('discarding during a save preserves the local reversion until its request completes', async () => {
  const pending = deferred<RecordValue>()
  const { runtime } = createStore(() => pending.promise)
  runtime.render().actions.updateField('location', 'Submitted')
  const saving = runtime.rerender().actions.save()
  await settle()
  runtime.rerender().actions.updateField('status', 'maintenance')
  runtime.rerender().actions.discard()
  runtime.rerender()
  expect(runtime.rerender().state.draft).toEqual(original)
  expect(runtime.rerender().state.isSaving).toBe(true)

  const persisted = { ...original, location: 'Submitted' }
  pending.resolve(persisted)
  await saving
  const result = runtime.rerender()
  expect(result.state.original).toEqual(persisted)
  expect(result.state.draft).toEqual(original)
  expect(result.state.isDirty).toBe(true)
  expect(result.state.isSaving).toBe(false)
  runtime.unmount()
})

test('failed saves roll back optimistic cache changes while preserving a retryable draft', async () => {
  const pending = deferred<void>()
  const persist = vi.fn(async () => { await pending.promise; throw new Error('Offline') })
  const { runtime, sync } = createStore(persist)
  runtime.render().actions.updateField('location', 'Submitted')
  const saving = runtime.rerender().actions.save()
  await settle()
  runtime.rerender().actions.updateField('status', 'maintenance')
  runtime.rerender()
  pending.resolve()
  await expect(saving).rejects.toThrow('Offline')
  expect(sync).toHaveBeenLastCalledWith(original)
  const result = runtime.rerender()
  expect(result.state.draft).toEqual({ ...original, location: 'Submitted', status: 'maintenance' })
  expect(result.state.isDirty).toBe(true)
  expect(result.state.error).toBe('Offline')
  expect(result.state.isSaving).toBe(false)
  runtime.unmount()
})

test('rapid duplicate saves share one request and release the guard after completion', async () => {
  const pending = deferred<RecordValue>()
  const persist = vi.fn().mockReturnValue(pending.promise)
  const { runtime } = createStore(persist)
  runtime.render().actions.updateField('location', 'Submitted')
  const actions = runtime.rerender().actions
  const first = actions.save()
  const duplicate = actions.save()
  expect(duplicate).toBe(first)
  await settle()
  expect(persist).toHaveBeenCalledOnce()
  pending.resolve({ ...original, location: 'Submitted' })
  await first
  runtime.rerender().actions.updateField('location', 'Second save')
  await runtime.rerender().actions.save()
  expect(persist).toHaveBeenCalledTimes(2)
  runtime.unmount()
})

test('completion from a previously selected record cannot overwrite its successor', async () => {
  const pending = deferred<RecordValue>()
  const { runtime, replace, sync } = createStore(() => pending.promise)
  runtime.render().actions.updateField('location', 'Submitted')
  const saving = runtime.rerender().actions.save()
  await settle()
  const nextRecord = { ...original, id: 'equipment-b', location: 'Other store' }
  replace(nextRecord)
  runtime.rerender()
  expect(runtime.rerender().state.draft).toEqual(nextRecord)
  pending.resolve({ ...original, location: 'Saved old record' })
  await saving
  expect(sync).not.toHaveBeenCalledWith({ ...original, location: 'Saved old record' })
  // A real provider updates only the matching collection item on sync.
  replace(nextRecord)
  expect(runtime.rerender().state.draft).toEqual(nextRecord)
  runtime.unmount()
})

test('resetting the same record invalidates a pending completion', async () => {
  const pending = deferred<RecordValue>()
  const { runtime, replace, sync } = createStore(() => pending.promise)
  runtime.render().actions.updateField('location', 'Submitted')
  const saving = runtime.rerender().actions.save()
  await settle()
  const replacement = { ...original, location: 'Reset value' }
  replace(replacement)
  runtime.rerender().actions.reset(replacement)
  runtime.rerender().actions.updateField('status', 'maintenance')
  runtime.rerender()
  pending.resolve({ ...original, location: 'Old completion' })
  await saving
  expect(runtime.rerender().state.draft).toEqual({ ...replacement, status: 'maintenance' })
  expect(sync).not.toHaveBeenCalledWith({ ...original, location: 'Old completion' })
  runtime.unmount()
})

test('a conflict atomically retains changed fields and adopts fresh server fields before explicit retry', async () => {
  const latest = { ...original, status: 'maintenance', updatedAt: 'latest' }
  const conflict = new EditableConflictError('Review the latest changes', latest)
  const { runtime, sync } = createStore(async () => { throw conflict })
  runtime.render().actions.updateField('location', 'My location')
  await expect(runtime.rerender().actions.save()).rejects.toBe(conflict)
  expect(runtime.rerender().state.original).toEqual(latest)
  expect(runtime.rerender().state.draft).toEqual({ ...latest, location: 'My location' })
  expect(runtime.rerender().state.isDirty).toBe(true)
  expect(runtime.rerender().state.error).toBe(conflict.message)
  expect(sync).toHaveBeenLastCalledWith(latest)
  runtime.rerender().actions.discard()
  expect(runtime.rerender().state.draft).toEqual(latest)
  runtime.unmount()
})


test('an unmounted editor cannot republish its late save into the cache', async () => {
  const pending = deferred<RecordValue>()
  const { runtime, sync } = createStore(() => pending.promise)
  runtime.render().actions.updateField('location', 'Submitted')
  const saving = runtime.rerender().actions.save()
  await settle()
  runtime.unmount()
  const persisted = { ...original, location: 'Late saved value' }
  pending.resolve(persisted)
  await saving
  expect(sync).not.toHaveBeenCalledWith(persisted)
})


test('divergent edits require a choice for each field and retry against the exact reviewed version', async () => {
  const latest = { ...original, location: 'Their location', status: 'maintenance', updatedAt: '2026-11-18T12:00:00.123456Z' }
  const newer = { ...latest, location: 'Newer location', updatedAt: '2026-11-18T12:00:00.123457Z' }
  const persist = vi.fn<(value: RecordValue) => Promise<RecordValue>>()
    .mockRejectedValueOnce(new EditableConflictError('Review these values', latest))
    .mockRejectedValueOnce(new EditableConflictError('Review these values', newer))
    .mockImplementation(async value => value)
  const { runtime } = createStore(persist)
  runtime.render().actions.updateField('location', 'My location')
  runtime.rerender().actions.updateField('status', 'booked')
  await expect(runtime.rerender().actions.save()).rejects.toThrow('Review these values')
  expect(runtime.rerender().state.conflicts).toEqual([['location'], ['status']])
  await expect(runtime.result!.actions.save()).rejects.toThrow('Choose which values to keep')
  runtime.result!.actions.resolveConflict('status', 'latest')
  expect(runtime.rerender().state.draft.status).toBe('maintenance')
  await expect(runtime.result!.actions.save()).rejects.toThrow('Choose which values to keep')
  expect(persist).toHaveBeenCalledOnce()
  runtime.result!.actions.resolveConflict('location', 'mine')
  await expect(runtime.rerender().actions.save()).rejects.toThrow('Review these values')
  expect(persist.mock.calls[1][0]).toMatchObject({ updatedAt: latest.updatedAt, status: 'maintenance', location: 'My location' })
  expect(runtime.rerender().state.conflicts).toEqual([['location']])
  runtime.result!.actions.resolveConflict('location', 'mine')
  await runtime.rerender().actions.save()
  expect(persist.mock.calls[2][0]).toMatchObject({ updatedAt: newer.updatedAt, location: 'My location' })
  runtime.unmount()
})

test('a matching competing edit settles without asking for a choice and preserves later typing', async () => {
  const response = Promise.withResolvers<RecordValue>()
  const latest = { ...original, location: 'Identical location', status: 'maintenance', updatedAt: '2026-11-18T12:00:00.123456Z' }
  const { runtime } = createStore(() => response.promise)
  runtime.render().actions.updateField('location', latest.location)
  const save = runtime.rerender().actions.save()
  await settle()
  runtime.rerender().actions.updateField('location', 'Changed while saving')
  response.reject(new EditableConflictError('Review these values', latest))
  await expect(save).resolves.toEqual(latest)
  expect(runtime.rerender().state).toMatchObject({ hasConflicts: false, draft: { ...latest, location: 'Changed while saving' } })
  runtime.unmount()
})

test('a conflict response cannot publish into a new workspace editor for the same id', async () => {
  const pending = Promise.withResolvers<RecordValue>()
  const { runtime, replace, sync } = createStore(() => pending.promise)
  runtime.render().actions.updateField('location', 'My location')
  const staleSave = runtime.rerender().actions.save
  const save = staleSave()
  await settle()
  const replacement = { ...original, location: 'Other workspace' }
  replace(replacement, 'another-workspace')
  runtime.rerender()
  expect(runtime.rerender().state.draft).toEqual(replacement)
  const late = { ...original, location: 'Late conflict' }
  pending.reject(new EditableConflictError('Review these values', late))
  await expect(save).rejects.toThrow('Review these values')
  expect(runtime.rerender().state).toMatchObject({ original: replacement, draft: replacement, hasConflicts: false })
  expect(sync).not.toHaveBeenCalledWith(late)
  await expect(staleSave()).rejects.toHaveProperty("name", "AbortError")
  runtime.unmount()
})
