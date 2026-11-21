import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred } from '../../../../helpers/async'
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useExclusiveTask } = await import('../../../../../apps/console/src/hooks/use-exclusive-task')

test('competing editor operations cannot start before a save response settles', async () => {
  const pending = deferred<boolean>()
  const runtime = new HookRuntime(() => useExclusiveTask('request'))
  const actions = runtime.render().actions
  const save = actions.run(() => pending.promise)
  const archive = vi.fn().mockResolvedValue(true)
  const remove = vi.fn().mockResolvedValue(true)
  expect(await actions.run(archive)).toBeUndefined()
  expect(await actions.run(remove)).toBeUndefined()
  expect(archive).not.toHaveBeenCalled()
  expect(remove).not.toHaveBeenCalled()
  pending.resolve(true)
  await save
  expect(await runtime.rerender().actions.run(archive)).toBe(true)
  runtime.unmount()
})

test('unmount and scope changes abort the old operation without locking the next editor', async () => {
  const pending = deferred<void>()
  let scope = 'a'
  let signal: AbortSignal | undefined
  const runtime = new HookRuntime(() => useExclusiveTask(scope))
  const old = runtime.render().actions.run(async (current) => { signal = current; await pending.promise })
  scope = 'b'
  runtime.rerender()
  expect(signal?.aborted).toBe(true)
  expect(await runtime.rerender().actions.run(async () => 'new')).toBe('new')
  pending.resolve()
  await old
  runtime.unmount()
})
