import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Request } from '@moc/types/requests'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearWorkspaceResources, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'

const changed = vi.fn()
const unsubscribe: Array<() => void> = []
vi.doMock('react', () => ({ ...React, ...createMockReactModule(), useSyncExternalStore: (subscribe: (notify: () => void) => () => void, snapshot: () => unknown) => {
  unsubscribe.push(subscribe(changed))
  return snapshot()
} }))
vi.doMock('@tanstack/react-query', async () => ({ ...await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query'), useQueryClient: () => queryClient }))
const { useRequestRecords } = await import('../../../../../apps/console/src/features/requests/use-request-records')
beforeEach(() => { clearWorkspaceResources(); changed.mockClear() })
afterEach(() => { for (const stop of unsubscribe.splice(0)) stop(); clearWorkspaceResources() })

test('detail creation schedules external-store notifications after the rendering turn and retains equal snapshot identity', async () => {
  const request = { id: 'request', title: 'Already loaded', updatedAt: '2026-11-18T10:00:00Z' } as Request
  const rows = [request]
  const archived: Request[] = []
  const runtime = new HookRuntime(() => useRequestRecords('a', rows, archived))
  const before = runtime.render()
  queryClient.setQueryData([...workspaceResourceKey('a', 'requests'), 'detail', request.id], { ...request })
  expect(changed).not.toHaveBeenCalled()
  await new Promise(resolve => setTimeout(resolve, 5))
  expect(changed).toHaveBeenCalled()
  expect(runtime.rerender()).toBe(before)
  runtime.unmount()
})
