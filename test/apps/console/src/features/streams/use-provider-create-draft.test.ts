import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
import { ProviderCreateOutcomeError } from '../../../../../../apps/console/src/data/provider-create-attempt'

const acknowledge = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast: vi.fn() }) }))
vi.doMock('../../../../../../apps/console/src/data/provider-create-attempt', async importOriginal => ({ ...await importOriginal<typeof import('../../../../../../apps/console/src/data/provider-create-attempt')>(), acknowledgeProviderCreateAttempt: acknowledge }))
const { useProviderCreateDraft } = await import('../../../../../../apps/console/src/features/streams/use-provider-create-draft')

test('unconfirmed outcomes survive closing, block ordinary submission, and reset only after explicit review', async () => {
  let cause: unknown = null
  const clear = vi.fn(() => { cause = null })
  const runtime = new HookRuntime(() => useProviderCreateDraft('workspace:user:youtube', cause, clear))
  runtime.render()
  const handle = runtime.rerender().attempt.current
  handle.stage = 'unconfirmed'
  const error = new ProviderCreateOutcomeError('Review YouTube before creating again', handle)
  cause = error
  runtime.rerender()
  cause = null
  expect(runtime.rerender().meta.blocksSubmit).toBe(true)
  expect(runtime.rerender().state.reviewError?.title).toBe('Review the provider outcome')
  vi.spyOn(error, 'resetAfterReview').mockImplementationOnce(async () => { handle.stage = 'ready' })
  await runtime.rerender().actions.resetAfterReview()
  expect(clear).toHaveBeenCalledOnce()
  expect(runtime.rerender().meta.blocksSubmit).toBe(false)
  runtime.unmount()
})

test('acknowledgement failure preserves a completed handle and cannot turn durable creation into failure', async () => {
  acknowledge.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined)
  const runtime = new HookRuntime(() => useProviderCreateDraft('workspace:user:zoom', null, vi.fn()))
  runtime.render()
  const handle = runtime.rerender().attempt.current
  handle.stage = 'complete'
  await expect(runtime.rerender().actions.complete()).resolves.toBeUndefined()
  expect(runtime.rerender().attempt.current).toBe(handle)
  await runtime.rerender().actions.complete()
  expect(runtime.rerender().attempt.current.id).not.toBe(handle.id)
  runtime.unmount()
})
