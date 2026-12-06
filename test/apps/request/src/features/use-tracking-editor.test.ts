import * as React from 'react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred } from '../../../../helpers/async'
import { toRequestEditData } from '../../../../../apps/request/src/features/tracking-submission'
import { reconcileEdit, resolveEditConflict } from '@moc/utils/reconcile-edit'
import type { TrackingRequestResult } from '../../../../../apps/request/src/types/tracking'
import type { RequestFormData } from '../../../../../apps/request/src/types/request'

class TrackingSubmissionError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null = null) {
    super(message)
  }
}
const lookup = vi.fn()
const react = createMockReactModule()
vi.doMock('react', () => ({ ...React, ...react, useLayoutEffect: react.useEffect }))
vi.doMock('../../../../../apps/request/src/data/tracking-submissions', () => ({
  lookupTrackingCode: lookup, TrackingSubmissionError,
}))
const { useTrackingEditor } = await import('../../../../../apps/request/src/features/hooks/use-tracking-editor')
type Options = Parameters<typeof useTrackingEditor<TrackingRequestResult, RequestFormData>>[0]

function useEditor(options: Options) {
  return useTrackingEditor(options)
}
const original: TrackingRequestResult = {
  id: 'request', trackingCode: 'REQ-ABC123', type: 'request', title: 'Original title',
  status: 'not_started', category: 'video', categoryName: 'Video', requestedBy: 'Requester',
  dueDate: '2099-11-30T14:00:00Z', who: 'Media team', what: 'Record', whenText: 'Sunday',
  whereText: 'Hall', why: 'Archive', how: 'Cameras', flow: null,
  createdAt: '2026-11-18T12:00:00Z', updatedAt: '2026-11-18T12:00:00Z',
}
const latest = { ...original, title: 'Someone else’s title', requestedBy: 'Latest requester', updatedAt: '2026-11-18T13:00:00Z' }
const update = vi.fn()
const onSaved = vi.fn()
const onRefreshed = vi.fn()
function options(): Options {
  return { result: original, toData: toRequestEditData, update, validate: () => true, onSaved, onRefreshed }
}
beforeEach(() => {
  lookup.mockReset()
  update.mockReset()
  onSaved.mockClear()
  onRefreshed.mockClear()
})

describe('public tracking conflict recovery', () => {
  test('preserves edits through a failed refresh and requires a choice before saving the latest version', async () => {
    update.mockRejectedValueOnce(new TrackingSubmissionError('This submission changed elsewhere. Refresh it and try again.', 409, 'stale'))
    lookup.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(latest)
    const runtime = new HookRuntime(useEditor)
    runtime.render(options())
    runtime.result!.actions.setData(current => ({ ...current, title: 'My edit' }))
    runtime.rerender()
    await runtime.result!.actions.save()
    runtime.rerender()
    expect(runtime.result!.state.saveDisabled).toBe(true)
    expect(runtime.result!.state.canRefresh).toBe(true)
    await runtime.result!.actions.refresh()
    runtime.rerender()
    expect(runtime.result!.state.data.title).toBe('My edit')
    expect(runtime.result!.state.saveDisabled).toBe(true)
    expect(runtime.result!.state.error).toContain('Could not load the latest details')
    expect(onRefreshed).not.toHaveBeenCalled()

    await runtime.result!.actions.refresh()
    runtime.rerender()
    expect(runtime.result!.state.data).toMatchObject({ title: 'My edit', requestedBy: 'Latest requester' })
    expect(runtime.result!.state.original.updatedAt).toBe(latest.updatedAt)
    expect(runtime.result!.state.conflicts).toEqual([['title']])
    expect(runtime.result!.state.saveDisabled).toBe(true)
    await expect(runtime.result!.actions.save()).resolves.toBe(false)
    expect(update).toHaveBeenCalledOnce()
    runtime.result!.actions.resolveConflict('title', 'mine')
    expect(runtime.rerender().state.saveDisabled).toBe(false)
    update.mockResolvedValue({ ...latest, title: 'My edit' })
    await runtime.result!.actions.save()
    expect(update.mock.calls[1]).toEqual([latest, { ...toRequestEditData(latest), title: 'My edit' }])
    expect(onSaved).toHaveBeenCalledWith({ ...latest, title: 'My edit' })
    runtime.unmount()
  })

  test('allows another save after a conflict without a stale or locked tracking code', async () => {
    update.mockRejectedValueOnce(new TrackingSubmissionError('Slot no longer available', 409, 'venue_slot_conflict')).mockResolvedValueOnce(latest)
    const runtime = new HookRuntime(useEditor)
    runtime.render(options())

    await expect(runtime.result!.actions.save()).resolves.toBe(false)
    runtime.rerender()
    expect(runtime.result!.state.canRefresh).toBe(false)
    expect(runtime.result!.state.saveDisabled).toBe(false)
    await expect(runtime.result!.actions.save()).resolves.toBe(true)
    runtime.unmount()
  })

  test('keeps the draft visible and prevents saving after the latest record becomes locked', async () => {
    lookup.mockResolvedValue({ ...latest, status: 'completed' })
    const runtime = new HookRuntime(useEditor)
    runtime.render(options())
    runtime.result!.actions.setData(current => ({ ...current, title: 'Keep this draft' }))
    runtime.rerender()
    await runtime.result!.actions.refresh()
    runtime.rerender()
    expect(runtime.result!.state.data.title).toBe('Keep this draft')
    expect(runtime.result!.state.error).toContain('Changes are now closed')
    await runtime.result!.actions.save()
    expect(update).not.toHaveBeenCalled()
    runtime.unmount()
  })

  test('ignores a refresh that finishes after the editor closes', async () => {
    const response = deferred<TrackingRequestResult>()
    lookup.mockReturnValue(response.promise)
    const runtime = new HookRuntime(useEditor)
    runtime.render(options())
    const pending = runtime.result!.actions.refresh()
    runtime.unmount()
    response.resolve(latest)
    await pending
    expect(onRefreshed).not.toHaveBeenCalled()
  })

  test('discards late conflict refresh after switching records and allows the new editor to save', async () => {
    const response = deferred<TrackingRequestResult>()
    lookup.mockReturnValue(response.promise)
    const runtime = new HookRuntime(useEditor)
    runtime.render(options())
    const pending = runtime.result!.actions.refresh()
    const successor = { ...original, id: 'successor', trackingCode: 'REQ-OTHER' }
    runtime.render({ ...options(), result: successor })
    runtime.rerender()
    update.mockResolvedValue(successor)
    await expect(runtime.result!.actions.save()).resolves.toBe(true)
    response.resolve(latest)
    await pending
    expect(onRefreshed).not.toHaveBeenCalled()
    expect(runtime.rerender().state.original.id).toBe(successor.id)
    runtime.unmount()
  })

  test('choosing the latest whole date group clears the partial draft without dropping other edits', async () => {
    const snapshot = { ...original, dueDate: '2099-12-01T14:00:00Z', updatedAt: '2026-11-18T13:00:00.123456Z' }
    lookup.mockResolvedValue(snapshot)
    const runtime = new HookRuntime(useEditor)
    runtime.render({ ...options(), fieldGroups: [['dueDate', 'dueDateParts']] })
    runtime.result!.actions.setData(current => ({
      ...current, title: 'My title', dueDate: '', dueDateParts: { date: '2099-11-30', time: '' },
    }))
    await runtime.result!.actions.refresh()
    expect(runtime.rerender().state.conflicts).toEqual([['dueDate', 'dueDateParts']])
    runtime.result!.actions.resolveConflict('dueDate', 'latest')
    expect(runtime.rerender().state.data).toEqual({ ...toRequestEditData(snapshot), title: 'My title' })
    update.mockResolvedValue({ ...snapshot, title: 'My title' })
    await expect(runtime.result!.actions.save()).resolves.toBe(true)
    expect(update.mock.calls[0][0].updatedAt).toBe(snapshot.updatedAt)
    runtime.unmount()
  })

  test('retains fields typed while a save is pending and updates the version for their next save', async () => {
    const response = deferred<TrackingRequestResult>()
    update.mockReturnValue(response.promise)
    const runtime = new HookRuntime(useEditor)
    runtime.render(options())
    const pending = runtime.result!.actions.save()
    runtime.result!.actions.setData(current => ({ ...current, who: 'Newer typing' }))
    runtime.rerender()
    response.resolve(latest)
    await pending
    runtime.rerender()
    expect(onSaved).not.toHaveBeenCalled()
    expect(runtime.result!.state.data).toMatchObject({ title: latest.title, who: 'Newer typing' })
    expect(runtime.result!.state.original.updatedAt).toBe(latest.updatedAt)
    runtime.unmount()
  })
})

test('keeps linked venue fields together when rebasing a changed recurring window', () => {
  const before = { venue: 'a', date: '2099-11-30', slots: ['14:00'], recurrence: null, requester: 'A' }
  const draft = { ...before, slots: ['15:00'] }
  const changed = { ...before, venue: 'b', date: '2099-12-01', slots: ['16:00'], requester: 'B' }
  const fields = [['venue', 'date', 'slots', 'recurrence']] as const
  const result = reconcileEdit(before, draft, changed, fields)
  expect(result).toEqual({ draft: { ...draft, requester: 'B' }, conflicts: fields })
  expect(resolveEditConflict(result.draft, changed, result.conflicts, 'venue', 'latest'))
    .toEqual({ draft: changed, conflicts: [] })
  expect(reconcileEdit(before, { ...changed, requester: 'A' }, changed, fields))
    .toEqual({ draft: changed, conflicts: [] })
})
