import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { ProviderCreateAttempt } from '@moc/types/streams/provider-create-attempt'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

const toast = vi.fn()
const syncStream = vi.fn()
const syncMeeting = vi.fn()
const fetchPending = vi.fn()
const retryCreation = vi.fn()
const dismissCreation = vi.fn()
let canCreate = true

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'workspace', role: { can_create: canCreate } }) }))
vi.doMock('../../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 'me' } }) }))
vi.doMock('../../../../../../apps/console/src/features/streams/streams-provider', () => ({ useStreams: () => ({ actions: { syncStream, syncMeeting } }) }))
vi.doMock('../../../../../../apps/console/src/data/retry-provider-creation', () => ({ fetchPendingProviderCreations: fetchPending, retryProviderCreation: retryCreation, dismissProviderCreation: dismissCreation }))
vi.doMock('../../../../../../apps/console/src/data/provider-create-draft', () => ({
  pendingCreationDetails: (attempt: ProviderCreateAttempt) => ({ title: String(attempt.draft?.title ?? 'Untitled'), startsAt: null, canRetry: true }),
  isCreationInProgress: (attempt: ProviderCreateAttempt) => attempt.stage === 'creating',
}))
const { usePendingCreations } = await import('../../../../../../apps/console/src/features/streams/use-pending-creations')

function attempt(id: string, overrides: Partial<ProviderCreateAttempt> = {}): ProviderCreateAttempt {
  return {
    id, localId: id, provider: 'youtube', workspaceId: 'workspace', generation: 'generation', fingerprint: 'fingerprint', notifyDestinations: null,
    stage: 'unconfirmed', operation: null, remoteIds: {}, message: 'YouTube did not answer.', revision: 1, draft: { title: `Stream ${id}` },
    createdBy: 'me', createdByName: 'Me', createdAt: '2026-12-15T10:00:00Z', updatedAt: '2026-12-15T10:00:00Z', ...overrides,
  }
}

async function mounted(attempts: ProviderCreateAttempt[]) {
  fetchPending.mockResolvedValue(attempts)
  const runtime = new HookRuntime(() => usePendingCreations())
  runtime.render()
  await vi.waitFor(() => expect(fetchPending).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve, 0))
  return runtime
}

beforeEach(() => { vi.clearAllMocks(); canCreate = true })

test('creators see every saved creation, naming who started the ones that are not theirs', async () => {
  const runtime = await mounted([attempt('own'), attempt('other', { createdBy: 'them', createdByName: 'Sam' }), attempt('busy', { stage: 'creating' })])
  const { state, meta } = runtime.rerender()
  expect(fetchPending).toHaveBeenCalledWith('workspace')
  expect(state.items.map((item) => [item.id, item.startedBy, item.isInProgress])).toEqual([['own', null, false], ['other', 'Sam', false], ['busy', null, true]])
  expect(meta.isVisible).toBe(true)
  runtime.unmount()
})

test('members who cannot create never load or see the group', async () => {
  canCreate = false
  const runtime = new HookRuntime(() => usePendingCreations())
  runtime.render()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(fetchPending).not.toHaveBeenCalled()
  expect(runtime.rerender().meta.isVisible).toBe(false)
  runtime.unmount()
})

test('a successful retry publishes the finished stream, announces it, and reloads the list', async () => {
  const runtime = await mounted([attempt('a')])
  const stream = { id: 'stream-1' }
  retryCreation.mockResolvedValueOnce({ provider: 'youtube', stream, warning: null })
  fetchPending.mockResolvedValue([])
  const item = runtime.rerender().state.items[0]
  await runtime.rerender().actions.retry(item)
  expect(retryCreation).toHaveBeenCalledWith(item.attempt)
  expect(syncStream).toHaveBeenCalledWith(stream)
  expect(toast).toHaveBeenCalledWith({ title: 'Stream created', variant: 'success' })
  expect(fetchPending).toHaveBeenCalledTimes(2)
  const settled = runtime.rerender()
  expect(settled.state.items).toEqual([])
  expect(settled.state.retryingId).toBeNull()
  runtime.unmount()
})

test('a retried meeting is published as a meeting and a provider warning is surfaced', async () => {
  const runtime = await mounted([attempt('z', { provider: 'zoom' })])
  const meeting = { id: 'meeting-1' }
  retryCreation.mockResolvedValueOnce({ provider: 'zoom', meeting, warning: 'Notification not sent.' })
  await runtime.rerender().actions.retry(runtime.rerender().state.items[0])
  expect(syncMeeting).toHaveBeenCalledWith(meeting)
  expect(syncStream).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledWith({ title: 'Meeting created', description: 'Notification not sent.', variant: 'warning' })
  runtime.unmount()
})

test('a failed retry reports the error, publishes nothing, and reloads the saved message', async () => {
  const runtime = await mounted([attempt('a')])
  retryCreation.mockRejectedValueOnce(new Error('Quota exceeded'))
  fetchPending.mockResolvedValue([attempt('a', { message: 'Quota exceeded' })])
  await runtime.rerender().actions.retry(runtime.rerender().state.items[0])
  expect(syncStream).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledWith({ title: "Couldn't create stream", description: 'Quota exceeded', variant: 'error' })
  expect(fetchPending).toHaveBeenCalledTimes(2)
  const settled = runtime.rerender()
  expect(settled.state.items[0].message).toBe('Quota exceeded')
  expect(settled.state.retryingId).toBeNull()
  runtime.unmount()
})

test('dismissing asks first, then removes the creation and reloads', async () => {
  const runtime = await mounted([attempt('a')])
  const item = runtime.rerender().state.items[0]
  runtime.rerender().actions.requestDismiss(item)
  expect(runtime.rerender().state).toMatchObject({ dismissOpen: true, dismissTarget: item })
  expect(dismissCreation).not.toHaveBeenCalled()
  fetchPending.mockResolvedValue([])
  await runtime.rerender().actions.confirmDismiss()
  expect(dismissCreation).toHaveBeenCalledWith(item.attempt)
  const settled = runtime.rerender()
  expect(settled.state.dismissOpen).toBe(false)
  expect(settled.state.items).toEqual([])
  runtime.unmount()
})

test('a failed dismissal keeps the dialog open with the reason', async () => {
  const runtime = await mounted([attempt('a')])
  runtime.rerender().actions.requestDismiss(runtime.rerender().state.items[0])
  dismissCreation.mockRejectedValueOnce(new Error('Offline'))
  await runtime.rerender().actions.confirmDismiss()
  expect(runtime.rerender().state).toMatchObject({ dismissOpen: true, dismissError: 'Offline' })
  expect(runtime.rerender().state.items).toHaveLength(1)
  runtime.unmount()
})

test('refresh reloads the list for the current workspace', async () => {
  const runtime = await mounted([attempt('a')])
  fetchPending.mockResolvedValue([attempt('a'), attempt('b')])
  await runtime.rerender().actions.refresh()
  expect(runtime.rerender().state.items.map((item) => item.id)).toEqual(['a', 'b'])
  runtime.unmount()
})

test('a creation in progress is reloaded until it settles, and a settled list is not polled', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    fetchPending.mockResolvedValue([attempt('busy', { stage: 'creating', message: null })])
    const runtime = new HookRuntime(() => usePendingCreations())
    runtime.render()
    await vi.advanceTimersByTimeAsync(0)
    runtime.rerender()
    expect(fetchPending).toHaveBeenCalledTimes(1)
    fetchPending.mockResolvedValue([attempt('busy')])
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchPending).toHaveBeenCalledTimes(2)
    const settled = runtime.rerender()
    expect(settled.state.items[0].isInProgress).toBe(false)
    await vi.advanceTimersByTimeAsync(20000)
    expect(fetchPending).toHaveBeenCalledTimes(2)
    runtime.unmount()
  } finally {
    vi.useRealTimers()
  }
})

test('a failed reload keeps polling a creation in progress', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    fetchPending.mockResolvedValue([attempt('busy', { stage: 'creating', message: null })])
    const runtime = new HookRuntime(() => usePendingCreations())
    runtime.render()
    await vi.advanceTimersByTimeAsync(0)
    runtime.rerender()
    fetchPending.mockRejectedValueOnce(new Error('offline'))
    await vi.advanceTimersByTimeAsync(5000)
    runtime.rerender()
    expect(fetchPending).toHaveBeenCalledTimes(2)
    fetchPending.mockResolvedValue([attempt('busy')])
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchPending).toHaveBeenCalledTimes(3)
    expect(runtime.rerender().state.items[0].isInProgress).toBe(false)
    runtime.unmount()
  } finally {
    vi.useRealTimers()
  }
})
