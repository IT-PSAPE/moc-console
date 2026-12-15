import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

const acknowledge = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../../apps/console/src/data/provider-create-attempt', async importOriginal => ({ ...await importOriginal<typeof import('../../../../../../apps/console/src/data/provider-create-attempt')>(), acknowledgeProviderCreateAttempt: acknowledge }))
const { useProviderCreateDraft } = await import('../../../../../../apps/console/src/features/streams/use-provider-create-draft')

test('a scope keeps one saved creation until it changes, then starts a fresh one', () => {
  const runtime = new HookRuntime((scope: string) => useProviderCreateDraft(scope))
  runtime.render('workspace:user:youtube')
  const first = runtime.rerender().attempt.current
  expect(runtime.rerender().attempt.current).toBe(first)
  runtime.render('workspace:user:zoom')
  runtime.rerender()
  expect(runtime.rerender().attempt.current.id).not.toBe(first.id)
  runtime.unmount()
})

test('an incomplete creation is not acknowledged', async () => {
  acknowledge.mockClear()
  const runtime = new HookRuntime(() => useProviderCreateDraft('workspace:user:youtube'))
  runtime.render()
  const handle = runtime.rerender().attempt.current
  handle.stage = 'unconfirmed'
  await runtime.rerender().actions.complete()
  expect(acknowledge).not.toHaveBeenCalled()
  expect(runtime.rerender().attempt.current).toBe(handle)
  runtime.unmount()
})

test('acknowledgement failure preserves a completed handle and cannot turn durable creation into failure', async () => {
  acknowledge.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined)
  const runtime = new HookRuntime(() => useProviderCreateDraft('workspace:user:zoom'))
  runtime.render()
  const handle = runtime.rerender().attempt.current
  handle.stage = 'complete'
  await expect(runtime.rerender().actions.complete()).resolves.toBeUndefined()
  expect(runtime.rerender().attempt.current).toBe(handle)
  await runtime.rerender().actions.complete()
  expect(runtime.rerender().attempt.current.id).not.toBe(handle.id)
  runtime.unmount()
})
