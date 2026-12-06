import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../helpers/async'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache } from '../../../../../apps/console/src/data/current-workspace'
import { captureWorkspaceCacheScope } from '../../../../../apps/console/src/data/workspace-cache-scope'
import { workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'
import { markConnectionForReauthentication } from '../../../../../apps/console/src/data/provider-connection-cache'

const toast = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
const { useProviderDisconnect } = await import('../../../../../apps/console/src/features/streams/use-provider-disconnect')
const original = { id: 'connection', workspaceId: 'a', generation: 'old', status: 'active' as const }
beforeEach(() => { clearCurrentWorkspaceCache(); vi.clearAllMocks() })
afterEach(clearCurrentWorkspaceCache)

test('disconnect completion cannot clear a replacement epoch even for the same provider account', async () => {
  const key = workspaceResourceKey('a', 'youtube-connection')
  queryClient.setQueryData(key, original)
  let connection = original
  const held = deferred<void>()
  const clear = vi.fn()
  const runtime = new HookRuntime(() => useProviderDisconnect({ connection, provider: 'YouTube', resource: 'youtube-connection', request: () => held.promise, onDisconnected: clear }))
  const disconnecting = runtime.render().disconnect()
  connection = { ...original, generation: 'replacement' }
  queryClient.setQueryData(key, connection)
  expect(runtime.rerender().isDisconnecting).toBe(false)
  held.resolve(); await disconnecting
  expect(clear).not.toHaveBeenCalled()
  expect(queryClient.getQueryData(key)).toEqual(connection)
  expect(toast).not.toHaveBeenCalled()
  runtime.unmount()
})

test('disconnect settlement can clear its captured cache after view unmount without late feedback', async () => {
  const key = workspaceResourceKey('a', 'zoom-connection')
  queryClient.setQueryData(key, original)
  const held = deferred<void>()
  const clear = vi.fn(() => queryClient.setQueryData(key, null))
  const runtime = new HookRuntime(() => useProviderDisconnect({ connection: original, provider: 'Zoom', resource: 'zoom-connection', request: () => held.promise, onDisconnected: clear }))
  const disconnecting = runtime.render().disconnect()
  runtime.unmount()
  held.resolve(); await disconnecting
  expect(clear).toHaveBeenCalledOnce()
  expect(queryClient.getQueryData(key)).toBeNull()
  expect(toast).not.toHaveBeenCalled()
})

test('a disconnect response from a cleared authenticated session cannot touch the new cache', async () => {
  const key = workspaceResourceKey('a', 'zoom-connection')
  queryClient.setQueryData(key, original)
  const held = deferred<void>()
  const clear = vi.fn()
  const runtime = new HookRuntime(() => useProviderDisconnect({ connection: original, provider: 'Zoom', resource: 'zoom-connection', request: () => held.promise, onDisconnected: clear }))
  const disconnecting = runtime.render().disconnect()
  clearCurrentWorkspaceCache()
  queryClient.setQueryData(key, { ...original, generation: 'new-session' })
  held.resolve(); await disconnecting
  expect(clear).not.toHaveBeenCalled()
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false)
  runtime.unmount()
})

test('a stale reauthentication hint cannot cancel an in-flight canonical reconnect read', async () => {
  const key = workspaceResourceKey('a', 'youtube-connection')
  queryClient.setQueryData(key, original)
  const held = deferred<typeof original>()
  const reading = queryClient.fetchQuery({ queryKey: key, queryFn: () => held.promise, staleTime: 0 })
  await settle()
  markConnectionForReauthentication(captureWorkspaceCacheScope('a'), 'youtube-connection', original)
  const replacement = { ...original, generation: 'replacement' }
  held.resolve(replacement)
  await expect(reading).resolves.toEqual(replacement)
  expect(queryClient.getQueryData(key)).toEqual(replacement)
})
