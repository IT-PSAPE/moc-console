import { afterEach, expect, test } from 'vitest'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { captureWorkspaceCacheScope } from '../../../../../apps/console/src/data/workspace-cache-scope'
import { publishWorkspaceEntity, removeWorkspaceEntity } from '../../../../../apps/console/src/data/workspace-entity-cache'
import { workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'

afterEach(clearCurrentWorkspaceCache)

test('an acknowledged mutation settles its captured workspace across A to B to A without touching B', () => {
  setCurrentWorkspaceIdMirror('a')
  const scope = captureWorkspaceCacheScope('a')
  queryClient.setQueryData(workspaceResourceKey('a', 'equipment'), [{ id: 'same', updatedAt: '2026-11-18T10:00:00Z' }])
  const other = [{ id: 'same', name: 'Workspace B', updatedAt: '2026-11-18T12:00:00Z' }]
  queryClient.setQueryData(workspaceResourceKey('b', 'equipment'), other)
  setCurrentWorkspaceIdMirror('b')
  const saved = { id: 'same', name: 'Workspace A saved', updatedAt: '2026-11-18T11:00:00Z' }
  expect(publishWorkspaceEntity(scope, 'equipment', saved)).toEqual(saved)
  expect(queryClient.getQueryData(workspaceResourceKey('a', 'equipment'))).toEqual([saved])
  expect(queryClient.getQueryData(workspaceResourceKey('b', 'equipment'))).toEqual(other)
  setCurrentWorkspaceIdMirror('a')
  expect(queryClient.getQueryData(workspaceResourceKey('a', 'equipment'))).toEqual([saved])
})

test('captured publication and deletion cannot affect a replacement authenticated session', () => {
  const scope = captureWorkspaceCacheScope('a')
  clearCurrentWorkspaceCache()
  const replacement = [{ id: 'same', updatedAt: '2026-11-18T10:00:00Z' }]
  queryClient.setQueryData(workspaceResourceKey('a', 'equipment'), replacement)
  expect(publishWorkspaceEntity(scope, 'equipment', { id: 'same', updatedAt: '2026-11-18T12:00:00Z' })).toBeUndefined()
  removeWorkspaceEntity(scope, 'equipment', 'same')
  expect(queryClient.getQueryData(workspaceResourceKey('a', 'equipment'))).toEqual(replacement)
})

test('settling a deep-link save publishes canonical detail while leaving its collection incomplete', () => {
  const scope = captureWorkspaceCacheScope('a')
  const saved = { id: 'deep-link', updatedAt: '2026-11-18T12:00:00Z' }
  publishWorkspaceEntity(scope, 'equipment', saved)
  expect(queryClient.getQueryData(workspaceResourceKey('a', 'equipment'))).toBeUndefined()
  expect(queryClient.getQueryData([...workspaceResourceKey('a', 'equipment'), 'detail', saved.id])).toEqual(saved)
})
