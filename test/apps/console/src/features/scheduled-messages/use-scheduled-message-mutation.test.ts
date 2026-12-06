import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { ScheduledSnapshot } from '@moc/notifications'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

const toast = vi.fn()
const apply = vi.fn()
const mutateScheduledMessage = vi.fn<(workspaceId: string, op: string, data: unknown) => Promise<ScheduledSnapshot>>()
const snapshot = { workspaceTimezone: 'UTC', occurrences: [], schedules: [], members: [], memberTypes: [], groups: [] } as ScheduledSnapshot
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceGeneration: () => 1 }))
vi.doMock('../../../../../../apps/console/src/features/scheduled-messages/services/scheduled-message-service', () => ({ mutateScheduledMessage }))
const { useScheduledMessageMutation } = await import('../../../../../../apps/console/src/features/scheduled-messages/use-scheduled-message-mutation')

beforeEach(() => { vi.resetAllMocks() })

test('a successful mutation applies the snapshot and toasts a terse success title', async () => {
  mutateScheduledMessage.mockResolvedValueOnce(snapshot)
  const runtime = new HookRuntime(useScheduledMessageMutation)
  const { mutate } = runtime.render({ workspaceId: 'one', timezone: 'UTC', apply })
  expect(await mutate('occurrence.delete', { id: 'o1' })).toBe(true)
  expect(apply).toHaveBeenCalledWith(snapshot)
  expect(toast).toHaveBeenCalledWith({ title: 'Message deleted', variant: 'success' })
  expect(runtime.rerender().busy).toBe(false)
  runtime.unmount()
})

test('a failed mutation toasts the reason once and leaves the snapshot untouched', async () => {
  mutateScheduledMessage.mockRejectedValueOnce(new Error('Revision changed'))
  const runtime = new HookRuntime(useScheduledMessageMutation)
  const { mutate } = runtime.render({ workspaceId: 'one', timezone: 'UTC', apply })
  expect(await mutate('occurrence.send', { id: 'o1' })).toBe(false)
  expect(apply).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledTimes(1)
  expect(toast).toHaveBeenCalledWith({ title: "Couldn't complete action", description: 'Revision changed', variant: 'error' })
  runtime.unmount()
})

test('a second mutation is ignored while one is in flight', async () => {
  let resolve: (value: ScheduledSnapshot) => void = () => undefined
  mutateScheduledMessage.mockReturnValueOnce(new Promise<ScheduledSnapshot>(done => { resolve = done }))
  const runtime = new HookRuntime(useScheduledMessageMutation)
  const { mutate } = runtime.render({ workspaceId: 'one', timezone: 'UTC', apply })
  const first = mutate('commands.sync', {})
  expect(await mutate('commands.sync', {})).toBe(false)
  resolve(snapshot)
  expect(await first).toBe(true)
  expect(mutateScheduledMessage).toHaveBeenCalledTimes(1)
  runtime.unmount()
})
