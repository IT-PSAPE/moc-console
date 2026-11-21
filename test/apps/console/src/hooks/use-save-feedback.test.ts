import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { CreatedRecordReviewError } from '../../../../../apps/console/src/utils/created-record-review-error'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

const toast = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
const { useSaveFeedback } = await import('../../../../../apps/console/src/hooks/use-save-feedback')

test('typed arguments reach the action and omitted success feedback adds no duplicate toast', async () => {
  const save = vi.fn<(id: string, signal: AbortSignal) => Promise<void>>().mockResolvedValue(undefined)
  const runtime = new HookRuntime(() => useSaveFeedback({ save, discard: vi.fn(), scope: 'record', errorTitle: 'Failed', errorMessage: 'Retry' }))
  const result = runtime.render()
  const controller = new AbortController()
  expect(await result.actions.save('item', controller.signal)).toBe(true)
  expect(save).toHaveBeenCalledExactlyOnceWith('item', controller.signal)
  expect(toast).not.toHaveBeenCalled()
  runtime.unmount()
})

test('discard invalidates old errors without removing the next active draft feedback', async () => {
  let reject: (error: Error) => void = () => undefined
  const save = vi.fn(() => new Promise<void>((_, fail) => { reject = fail }))
  const runtime = new HookRuntime(() => useSaveFeedback({ save, discard: vi.fn(), scope: 'record', errorTitle: 'Failed', errorMessage: 'Retry' }))
  const pending = runtime.render().actions.save()
  runtime.rerender().actions.discard()
  reject(new Error('Obsolete'))
  expect(await pending).toBe(false)
  expect(runtime.rerender().state.error).toBe(null)
  runtime.unmount()
})


test('generic error metadata preserves existing review callers while the raw typed cause stays separate', async () => {
  const cause = new CreatedRecordReviewError('Review the saved record', '/broadcasts/existing')
  const save = vi.fn().mockRejectedValueOnce(cause)
  const runtime = new HookRuntime(() => useSaveFeedback({ save, discard: vi.fn(), scope: 'record', errorTitle: 'Failed', errorMessage: 'Retry' }))
  expect(await runtime.render().actions.save()).toBe(false)
  expect(runtime.rerender().state).toEqual({ cause, error: { title: 'Already created with different details', description: 'Review the saved record', reviewHref: '/broadcasts/existing' } })
  runtime.rerender().actions.clear()
  expect(runtime.rerender().state.cause).toBe(null)
  runtime.unmount()
})
