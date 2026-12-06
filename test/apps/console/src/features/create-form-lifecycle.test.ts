import * as React from 'react'
import type { ChangeEvent } from 'react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred } from '../../../../helpers/async'
import { CreatedRecordReviewError } from '../../../../../apps/console/src/utils/created-record-review-error'

const toast = vi.fn()
let workspaceId = 'workspace-a'
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
const { useCreateEquipmentForm } = await import('../../../../../apps/console/src/features/equipment/use-create-equipment-form')
const { useCreateChecklistForm } = await import('../../../../../apps/console/src/features/checklists/use-create-checklist-form')

type Kind = 'equipment' | 'checklist'
type Draft = { name: string }

function change(value: string): ChangeEvent<HTMLInputElement> {
  return { target: { value } } as ChangeEvent<HTMLInputElement>
}

function createForm(kind: Kind, create: (draft: Draft, attemptId?: string) => Promise<void>) {
  let open = true
  const onOpenChange = vi.fn((next: boolean) => { open = next })
  const runtime = new HookRuntime(() => kind === 'equipment'
    ? useCreateEquipmentForm(open, create, onOpenChange)
    : useCreateChecklistForm(open, onOpenChange, create))
  runtime.render()

  function fill(name: string): void {
    const actions = runtime.rerender().actions
    actions.changeName(change(name))
    if ('changeSerialNumber' in actions) {
      actions.changeSerialNumber(change(' SERIAL-001 '))
      actions.changeCategory('audio')
      actions.changeLocation(change(' Store room '))
    } else actions.changeDescription(change(' Ready for service '))
    runtime.rerender()
  }

  function replaceOpen(next: boolean): void {
    open = next
    runtime.rerender()
    runtime.rerender()
  }

  return { runtime, fill, onOpenChange, replaceOpen }
}

beforeEach(() => { vi.clearAllMocks(); workspaceId = 'workspace-a' })

describe.each<Kind>(['equipment', 'checklist'])('%s create form', (kind) => {
  test('an empty submit reports the missing name inline instead of disabling the button', async () => {
    const create = vi.fn().mockResolvedValue(undefined)
    const { runtime, onOpenChange } = createForm(kind, create)

    expect(runtime.rerender().state).toMatchObject({ canSubmit: true, nameError: undefined })
    await runtime.rerender().actions.submit()

    expect(create).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(runtime.rerender().state.nameError).toBe('Enter a name.')
    runtime.rerender().actions.changeName(change('Camera'))
    expect(runtime.rerender().state.nameError).toBeUndefined()
    runtime.unmount()
  })

  test('workspace changes invalidate old requests and preserve the newer submission guard', async () => {
    const old = deferred<void>()
    const current = deferred<void>()
    const create = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const { runtime, fill, onOpenChange } = createForm(kind, create)
    fill('Old workspace')
    const oldSaving = runtime.rerender().actions.submit()
    workspaceId = 'workspace-b'
    runtime.rerender()
    expect(runtime.rerender().state.form.name).toBe('')
    fill('New workspace')
    const saving = runtime.rerender().actions.submit()
    old.resolve()
    await oldSaving
    expect(runtime.rerender().state.isSubmitting).toBe(true)
    expect(runtime.rerender().state.form.name).toBe('New workspace')
    await runtime.rerender().actions.submit()
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[0][1]).not.toBe(create.mock.calls[1][1])
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    current.resolve()
    await saving
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    runtime.unmount()
  })

  test('retries retain one attempt identity until Cancel starts a fresh form', async () => {
    const create = vi.fn<(draft: Draft, attemptId?: string) => Promise<void>>().mockRejectedValue(new Error('Response and readback unavailable'))
    const { runtime, fill, replaceOpen } = createForm(kind, create)
    fill('First details')
    await runtime.rerender().actions.submit()
    fill('Edited retry details')
    await runtime.rerender().actions.submit()
    expect(create.mock.calls[0][1]).toBeTruthy()
    expect(create.mock.calls[1][1]).toBe(create.mock.calls[0][1])
    runtime.rerender().actions.changeOpen(false)
    replaceOpen(false)
    replaceOpen(true)
    fill('Fresh form')
    await runtime.rerender().actions.submit()
    expect(create.mock.calls[2][1]).not.toBe(create.mock.calls[0][1])
    runtime.unmount()
  })

  test('canonical differences retain newer details and expose an explicit review action', async () => {
    const create = vi.fn().mockRejectedValue(new CreatedRecordReviewError('Your newer details are kept.', '/saved/created-id'))
    const { runtime, fill, onOpenChange } = createForm(kind, create)
    fill('Newer unsaved details')
    await runtime.rerender().actions.submit()
    expect(runtime.rerender().state.form.name).toBe('Newer unsaved details')
    expect(runtime.rerender().state.error).toEqual({ title: 'Already created with different details', description: 'Your newer details are kept.', reviewHref: '/saved/created-id' })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    runtime.unmount()
  })

  test('failure keeps all fields and retry closes only after confirmed success', async () => {
    const create = vi.fn<(draft: Draft) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Temporarily unavailable'))
      .mockRejectedValueOnce(new Error('Still unavailable'))
      .mockResolvedValueOnce()
    const { runtime, fill, onOpenChange } = createForm(kind, create)
    fill(' New draft ')
    const draft = { ...runtime.rerender().state.form }

    await runtime.rerender().actions.submit()
    expect(runtime.rerender().state.form).toEqual(draft)
    expect(runtime.rerender().state.canSubmit).toBe(true)
    expect(runtime.rerender().state.error?.description).toBe('Temporarily unavailable')
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    await runtime.rerender().actions.submit()
    expect(runtime.rerender().state.error?.description).toBe('Still unavailable')
    expect(runtime.rerender().state.form).toEqual(draft)

    await runtime.rerender().actions.submit()
    expect(create).toHaveBeenCalledTimes(3)
    expect(create).toHaveBeenLastCalledWith(kind === 'equipment'
      ? { name: 'New draft', serialNumber: 'SERIAL-001', category: 'audio', location: 'Store room' }
      : { name: 'New draft', description: 'Ready for service' }, expect.any(String))
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    expect(runtime.rerender().state.form.name).toBe('')
    expect(runtime.rerender().state.error).toBeNull()
    expect(toast).toHaveBeenCalledExactlyOnceWith({ title: kind === 'equipment' ? 'Equipment added' : 'Checklist template created', variant: 'success' })
    runtime.unmount()
  })

  test('a pending create keeps the draft and guards duplicate calls before rerender', async () => {
    const pending = deferred<void>()
    const create = vi.fn().mockReturnValue(pending.promise)
    const { runtime, fill, onOpenChange } = createForm(kind, create)
    fill('Pending draft')
    const actions = runtime.rerender().actions
    const first = actions.submit()
    const duplicate = actions.submit()
    expect(create).toHaveBeenCalledOnce()
    expect(runtime.rerender().state.isSubmitting).toBe(true)
    expect(runtime.rerender().state.canSubmit).toBe(false)
    expect(runtime.rerender().state.form.name).toBe('Pending draft')
    expect(onOpenChange).not.toHaveBeenCalled()
    pending.resolve()
    await Promise.all([first, duplicate])
    expect(runtime.rerender().state.isSubmitting).toBe(false)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    runtime.unmount()
  })

  test.each(['success', 'failure'] as const)('a canceled %s cannot clear, close, or report against a newer draft', async (result) => {
    const pending = deferred<void>()
    const create = vi.fn().mockImplementationOnce(async () => {
      await pending.promise
      if (result === 'failure') throw new Error('Late error')
    }).mockResolvedValueOnce(undefined)
    const { runtime, fill, onOpenChange, replaceOpen } = createForm(kind, create)
    fill('Old draft')
    const saving = runtime.rerender().actions.submit()
    runtime.rerender().actions.changeOpen(false)
    replaceOpen(false)
    replaceOpen(true)
    fill('New draft')
    onOpenChange.mockClear()
    pending.resolve()
    await saving
    expect(runtime.rerender().state.form.name).toBe('New draft')
    expect(runtime.rerender().state.canSubmit).toBe(true)
    expect(runtime.rerender().state.error).toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    await runtime.rerender().actions.submit()
    expect(create).toHaveBeenCalledTimes(2)
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    runtime.unmount()
  })

  test('external closing also resets a draft and invalidates its pending completion', async () => {
    const pending = deferred<void>()
    const { runtime, fill, replaceOpen, onOpenChange } = createForm(kind, () => pending.promise)
    fill('Old draft')
    const saving = runtime.rerender().actions.submit()
    replaceOpen(false)
    expect(runtime.rerender().state.form.name).toBe('')
    replaceOpen(true)
    fill('External reopen')
    pending.resolve()
    await saving
    expect(runtime.rerender().state.form.name).toBe('External reopen')
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    runtime.unmount()
  })

  test.each(['success', 'failure'] as const)('unmount ignores late %s', async (result) => {
    const pending = deferred<void>()
    async function create(): Promise<void> {
      await pending.promise
      if (result === 'failure') throw new Error('Late error')
    }
    const { runtime, fill, onOpenChange } = createForm(kind, create)
    fill('Unmounted draft')
    const saving = runtime.rerender().actions.submit()
    runtime.unmount()
    pending.resolve()
    await saving
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })
})
