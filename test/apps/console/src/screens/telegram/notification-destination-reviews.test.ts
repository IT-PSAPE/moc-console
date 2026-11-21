import * as React from 'react'
import { InfiniteQueryObserver, type InfiniteData } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { NotificationDestinationReviewItem, NotificationDestinationReviewPage } from '@moc/sdk/notification-settings'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../../helpers/async'
import { queryClient } from '../../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../../apps/console/src/data/current-workspace'
import { workspaceResourceKey } from '../../../../../../apps/console/src/data/workspace-resource-cache'
import type { TelegramGroup } from '../../../../../../apps/console/src/data/fetch-telegram-groups'

let workspaceId = 'review-a'
let canManage = true
const fetchPage = vi.fn<(...args: unknown[]) => Promise<NotificationDestinationReviewPage>>()
const resumeJob = vi.fn()
const observers: InfiniteQueryObserver[] = []
vi.doMock('react', () => ({ ...React, ...createMockReactModule(), useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot() }))
vi.doMock('@tanstack/react-query', async importOriginal => {
  const original = await importOriginal<typeof import('@tanstack/react-query')>()
  return { ...original, useQueryClient: () => queryClient, useInfiniteQuery: (options: ConstructorParameters<typeof InfiniteQueryObserver>[1]) => {
    const observer = new InfiniteQueryObserver(queryClient, options)
    observers.push(observer)
    return observer.getCurrentResult()
  } }
})
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId, role: { can_manage_roles: canManage } }) }))
vi.doMock('../../../../../../apps/console/src/data/notification-destination-reviews', () => ({ fetchNotificationDestinationReviews: (...args: unknown[]) => fetchPage(...args), resumeNotificationDestinationReview: (...args: unknown[]) => resumeJob(...args) }))
const { useNotificationDestinationReviews } = await import('../../../../../../apps/console/src/screens/telegram/use-notification-destination-reviews')
const destination = { groupChatId: 'current-group', threadId: null }
const groups: TelegramGroup[] = [{ chatId: destination.groupChatId, title: 'Current team', active: true, removedAt: null, topics: [{ threadId: null, name: 'General', closed: false }] } as TelegramGroup]
const item: NotificationDestinationReviewItem = { id: 'same-job', eventType: 'stream.created', entityType: 'stream', entityId: 'stream', title: 'Unresolved stream', groupChatId: 'old-group', threadId: null, destinationLabel: 'Old group', reason: 'Original destination could not be verified.', createdAt: '2026-11-18T00:00:00Z', attemptCount: 3, canResume: true, blockedReason: null, alreadySent: false }
function key(workspace = workspaceId) { return workspaceResourceKey(workspace, 'notification-destination-reviews') }
function seed(items = [item], workspace = workspaceId, nextCursor: string | null = null): void { queryClient.setQueryData<InfiniteData<NotificationDestinationReviewPage>>(key(workspace), { pages: [{ items, nextCursor }], pageParams: [undefined] }) }
function readItems(workspace = workspaceId) { return queryClient.getQueryData<InfiniteData<NotificationDestinationReviewPage>>(key(workspace))?.pages.flatMap(page => page.items) }
function runtime() { return new HookRuntime(() => useNotificationDestinationReviews(groups)) }
beforeEach(() => { clearCurrentWorkspaceCache(); workspaceId = 'review-a'; canManage = true; setCurrentWorkspaceIdMirror(workspaceId); seed(); fetchPage.mockReset().mockResolvedValue({ items: [], nextCursor: null }); resumeJob.mockReset().mockResolvedValue({ id: item.id, status: 'pending' }) })
afterEach(() => { observers.splice(0).forEach(observer => observer.destroy()); clearCurrentWorkspaceCache() })

test('Resume requires exactly one valid current destination and respects blocked rows', async () => {
  const view = runtime()
  await view.render().actions.resume(item.id)
  view.result?.actions.changeDestinations(item.id, [destination, { ...destination, threadId: 99 }])
  await view.rerender().actions.resume(item.id)
  view.result?.actions.changeDestinations(item.id, [{ ...destination, groupChatId: 'old-group' }])
  await view.rerender().actions.resume(item.id)
  seed([{ ...item, canResume: false, blockedReason: 'Entity no longer exists.' }])
  view.result?.actions.changeDestinations(item.id, [destination])
  expect(view.rerender().state.rows[0].resumeDisabled).toBe(true)
  await view.result?.actions.resume(item.id)
  expect(resumeJob).not.toHaveBeenCalled()
  view.unmount()
})

test('a failed Resume preserves its selected target and retry submits the same job once', async () => {
  resumeJob.mockRejectedValueOnce(new Error('Temporary delivery failure'))
  const view = runtime()
  view.render().actions.changeDestinations(item.id, [destination])
  await view.rerender().actions.resume(item.id)
  const failed = view.rerender().state.rows[0]
  expect(failed.destinations).toEqual([destination])
  expect(failed.error).toBe('Temporary delivery failure')
  expect(readItems()).toEqual([item])
  await view.result?.actions.resume(item.id)
  expect(resumeJob.mock.calls).toEqual([['review-a', item.id, destination], ['review-a', item.id, destination]])
  expect(readItems()).toEqual([])
  expect(queryClient.getQueryState(key())?.isInvalidated).toBe(true)
  view.unmount()
})

test('pending Resume blocks duplicate activation and destination replacement', async () => {
  const held = deferred<{ id: string; status: string }>()
  resumeJob.mockReturnValueOnce(held.promise)
  const view = runtime()
  view.render().actions.changeDestinations(item.id, [destination])
  const actions = view.rerender().actions
  const saving = actions.resume(item.id)
  await actions.resume(item.id)
  actions.changeDestinations(item.id, [])
  expect(view.rerender().state.rows[0]).toMatchObject({ pending: true, resumeDisabled: true, destinations: [destination] })
  expect(resumeJob).toHaveBeenCalledTimes(1)
  held.resolve({ id: item.id, status: 'pending' }); await saving
  view.unmount()
})

test('an origin workspace completion settles only its own review list after switching', async () => {
  const held = deferred<{ id: string; status: string }>()
  resumeJob.mockReturnValueOnce(held.promise)
  const view = runtime()
  view.render().actions.changeDestinations(item.id, [destination])
  const saving = view.rerender().actions.resume(item.id)
  workspaceId = 'review-b'; setCurrentWorkspaceIdMirror(workspaceId)
  const other = { ...item, title: 'Other workspace job' }
  seed([other])
  expect(view.rerender().state.rows[0]).toMatchObject({ title: other.title, destinations: [], error: null, pending: false })
  held.resolve({ id: item.id, status: 'sent' }); await saving
  expect(readItems('review-a')).toEqual([])
  expect(readItems('review-b')).toEqual([other])
  view.unmount()
})

test('membership loss hides cached work, stops new actions and ignores late row feedback', async () => {
  const held = deferred<void>()
  resumeJob.mockImplementationOnce(async () => { await held.promise; throw new Error('Manager permission was revoked') })
  const view = runtime()
  view.render().actions.changeDestinations(item.id, [destination])
  const saving = view.rerender().actions.resume(item.id)
  canManage = false
  const denied = view.rerender()
  expect(denied.meta.visible).toBe(false)
  expect(denied.state.rows).toEqual([])
  denied.actions.retry(); denied.actions.loadMore(); await denied.actions.resume(item.id)
  expect(fetchPage).not.toHaveBeenCalled()
  held.resolve(); await saving
  expect(resumeJob).toHaveBeenCalledTimes(1)
  expect(view.rerender().state.rows).toEqual([])
  view.unmount()
})

test('completion after unmount cannot touch the replacement signed-in session', async () => {
  const held = deferred<{ id: string; status: string }>()
  resumeJob.mockReturnValueOnce(held.promise)
  const view = runtime()
  view.render().actions.changeDestinations(item.id, [destination])
  const saving = view.rerender().actions.resume(item.id)
  view.unmount(); clearCurrentWorkspaceCache()
  const replacement = { ...item, title: 'New private job' }
  seed([replacement])
  held.resolve({ id: item.id, status: 'pending' }); await saving
  expect(readItems()).toEqual([replacement])
  expect(queryClient.getQueryState(key())?.isInvalidated).toBe(false)
})

test('real infinite-query pagination preserves existing rows through load-more failure and retry', async () => {
  seed([item], workspaceId, 'next-page')
  fetchPage.mockRejectedValueOnce(new Error('Page temporarily unavailable')).mockResolvedValueOnce({ items: [{ ...item, id: 'second-job' }], nextCursor: null })
  const view = runtime()
  view.render().actions.loadMore(); await settle()
  expect(view.rerender().state.error).toBe('Page temporarily unavailable')
  expect(view.result?.state.rows.map(row => row.id)).toEqual([item.id])
  view.result?.actions.loadMore(); await settle()
  expect(fetchPage.mock.calls).toEqual([['review-a', 'next-page'], ['review-a', 'next-page']])
  expect(view.rerender().state.rows.map(row => row.id)).toEqual([item.id, 'second-job'])
  expect(view.result?.meta.hasMore).toBe(false)
  view.unmount()
})

test('an empty response stays quiet while a list failure exposes an inline retry state', async () => {
  queryClient.removeQueries({ queryKey: key(), exact: true })
  const view = runtime()
  expect(view.render().meta.visible).toBe(false)
  fetchPage.mockRejectedValueOnce(new Error('Review list unavailable'))
  view.result?.actions.retry(); await settle()
  expect(view.rerender().state.error).toBe('Review list unavailable')
  expect(view.result?.meta.visible).toBe(true)
  view.result?.actions.retry(); await settle()
  expect(view.rerender().meta.visible).toBe(false)
  view.unmount()
})
