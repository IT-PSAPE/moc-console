import * as React from 'react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred } from '../../../../helpers/async'
import type { StoredSubmissionDraft, SubmissionDraftKind } from '../../../../../apps/request/src/data/submission-draft-storage'
import { getEmptyRequestDraft, getEmptyBookingDraft, getEmptyVenueBookingDraft } from '../../../../../apps/request/src/data/submission-draft-values'

type Draft = StoredSubmissionDraft<SubmissionDraftKind>
type Receipt = { id: string; trackingCode: string; detailsChanged?: boolean }
type Options = {
  kind: SubmissionDraftKind
  draft: Draft
  hasMeaningfulChanges: boolean
  submit: (data: Draft['data'], submissionId: string) => Promise<Receipt>
}
const react = createMockReactModule()
let stored: Draft | null = null
let durable = true
const id = "11111111-1111-4111-8111-111111111111"
const save = vi.fn(async (_kind: SubmissionDraftKind, draft: Draft) => {
  const submissionId = draft.submissionId ?? stored?.submissionId ?? id
  stored = { ...draft, submissionId }
  return { saved: durable, submissionId }
})
const clear = vi.fn(() => { stored = null })
const recordRecovery = vi.fn()
vi.doMock('react', () => ({ ...React, ...react, useLayoutEffect: react.useEffect }))
vi.doMock('../../../../../apps/request/src/data/submission-draft-storage', () => ({
  saveSubmissionDraft: save,
  clearAcceptedSubmissionDraft: clear,
  recordSubmissionRecovery: recordRecovery,
}))
const { useSubmissionAttempt } = await import('../../../../../apps/request/src/features/hooks/use-submission-attempt')

function useAttempt(options: Options) {
  return useSubmissionAttempt(options)
}

const cases: Array<{ kind: SubmissionDraftKind; data: Draft['data'] }> = [
  { kind: 'request', data: { ...getEmptyRequestDraft(), title: 'Request' } },
  { kind: 'booking', data: { ...getEmptyBookingDraft(), title: 'Booking' } },
  { kind: 'venue', data: { ...getEmptyVenueBookingDraft(), requestedBy: 'Requester' } },
]

beforeEach(() => {
  stored = null
  durable = true
  save.mockClear()
  clear.mockClear()
  recordRecovery.mockClear()
})

describe('durable public submission attempts', () => {
  test.each(cases)('$kind keeps one identity across failures and concurrent local retries', async ({ kind, data }) => {
    const response = deferred<Receipt>()
    const post = vi.fn<Options['submit']>().mockRejectedValueOnce(new Error('Connection reset')).mockImplementation(() => response.promise)
    const options: Options = { kind, draft: { step: 2, data }, hasMeaningfulChanges: true, submit: post }
    const runtime = new HookRuntime(useAttempt)
    runtime.render(options)
    await expect(runtime.result!.actions.submit()).resolves.toBeNull()
    runtime.rerender()
    const key = post.mock.calls[0][1]
    expect(stored?.submissionId).toBe(key)
    const retry = runtime.result!.actions.submit()
    await expect(runtime.result!.actions.submit()).resolves.toBeNull()
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(post.mock.calls[1][1]).toBe(key)
    response.resolve({ id: 'saved', trackingCode: 'CODE' })
    await expect(retry).resolves.toEqual({ id: 'saved', trackingCode: 'CODE' })
    expect(clear).toHaveBeenCalledWith(kind, { step: 2, data, submissionId: key })
    runtime.unmount()
  })

  test.each(cases)('$kind suppresses departed-form completion and resumes the persisted identity', async ({ kind, data }) => {
    const response = deferred<Receipt>()
    const post = vi.fn<Options['submit']>().mockImplementation(() => response.promise)
    const options: Options = { kind, draft: { step: 2, data }, hasMeaningfulChanges: true, submit: post }
    const first = new HookRuntime(useAttempt)
    first.render(options)
    const pending = first.result!.actions.submit()
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    const savedDraft = stored!
    first.unmount()
    response.resolve({ id: 'saved', trackingCode: 'CODE' })
    await expect(pending).resolves.toBeNull()
    expect(clear).not.toHaveBeenCalled()
    const resumed = new HookRuntime(useAttempt)
    resumed.render({ ...options, draft: savedDraft })
    await expect(resumed.result!.actions.submit()).resolves.toEqual({ id: 'saved', trackingCode: 'CODE' })
    expect(post.mock.calls[1][1]).toBe(post.mock.calls[0][1])
    resumed.unmount()
  })

  test('keeps a revised draft when the API returns an earlier receipt', async () => {
    const post = vi.fn<Options['submit']>().mockResolvedValue({ id: 'saved', trackingCode: 'CODE', detailsChanged: true })
    const runtime = new HookRuntime(useAttempt)
    runtime.render({ kind: 'request', draft: { step: 4, data: cases[0].data }, hasMeaningfulChanges: true, submit: post })

    await expect(runtime.result!.actions.submit()).resolves.toMatchObject({ detailsChanged: true, submissionId: id })
    expect(recordRecovery).toHaveBeenCalledWith('request', id, { trackingCode: 'CODE', title: undefined })
    expect(clear).not.toHaveBeenCalled()
    runtime.unmount()
  })

  test('stops before sending when the submission identity cannot be stored durably', async () => {
    durable = false
    const post = vi.fn<Options['submit']>()
    const runtime = new HookRuntime(useAttempt)
    runtime.render({ kind: 'request', draft: { step: 4, data: cases[0].data }, hasMeaningfulChanges: true, submit: post })
    await expect(runtime.result!.actions.submit()).resolves.toBeNull()
    runtime.rerender()
    expect(post).not.toHaveBeenCalled()
    expect(runtime.result!.state.error).toContain('Allow local or session storage')
    runtime.unmount()
  })
})
