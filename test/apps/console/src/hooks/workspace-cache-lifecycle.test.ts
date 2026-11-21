import { afterEach, expect, test, vi } from 'vitest'
import { clearCurrentWorkspaceCache, getCurrentWorkspaceGeneration, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { getWorkspaceCacheSession, subscribeWorkspaceCacheLifecycle } from '../../../../../apps/console/src/data/workspace-cache-scope'
import { useWorkspaceCacheLifecycle } from '../../../../../apps/console/src/hooks/use-workspace-cache-lifecycle'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { renderQueryHook } from '../../../../helpers/query-hook'

afterEach(clearCurrentWorkspaceCache)

test('lifecycle snapshots observe workspace changes and session clearing independently', () => {
  setCurrentWorkspaceIdMirror('a')
  const initial = renderQueryHook(useWorkspaceCacheLifecycle, queryClient)
  expect(renderQueryHook(useWorkspaceCacheLifecycle, queryClient)).toEqual(initial)
  setCurrentWorkspaceIdMirror('b')
  const moved = renderQueryHook(useWorkspaceCacheLifecycle, queryClient)
  expect(moved.generation).toBeGreaterThan(initial.generation)
  expect(moved.session).toBe(initial.session)
  clearCurrentWorkspaceCache()
  const cleared = renderQueryHook(useWorkspaceCacheLifecycle, queryClient)
  expect(cleared.session).toBeGreaterThan(moved.session)
  expect(cleared).toEqual({ generation: getCurrentWorkspaceGeneration(), session: getWorkspaceCacheSession() })
})

test('lifecycle subscribers are notified after the render stack and can unsubscribe', async () => {
  await Promise.resolve()
  const listener = vi.fn()
  const unsubscribe = subscribeWorkspaceCacheLifecycle(listener)
  setCurrentWorkspaceIdMirror('a')
  setCurrentWorkspaceIdMirror('b')
  expect(listener).not.toHaveBeenCalled()
  await Promise.resolve()
  expect(listener).toHaveBeenCalledTimes(1)
  unsubscribe()
  setCurrentWorkspaceIdMirror('a')
  await Promise.resolve()
  expect(listener).toHaveBeenCalledTimes(1)
})
