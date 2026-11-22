import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { ChangeEvent } from 'react'
import { BroadcastCreationPendingError } from '../../../../../../apps/console/src/data/create-broadcast'
import type { BroadcastFormSubmit } from '../../../../../../apps/console/src/features/broadcasts/broadcast-editor-types'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

const toast = vi.fn()
const discardAttempt = vi.fn()
let workspaceId = 'workspace-one'
let attemptId = 0
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
vi.doMock('../../../../../../apps/console/src/features/broadcasts/broadcast-file-check', () => ({ checkBroadcastFiles: async (files: File[]) => ({ acceptedFiles: files, rejections: [] }) }))
vi.doMock('../../../../../../apps/console/src/data/mutate-broadcasts', () => ({ createBroadcastAttempt: () => ({ id: String(++attemptId), uploads: [] }), discardBroadcastAttempt: (...args: unknown[]) => discardAttempt(...args) }))
const { useBroadcastForm } = await import('../../../../../../apps/console/src/features/broadcasts/use-broadcast-form')
function titleChange(value: string): ChangeEvent<HTMLInputElement> { return { target: { value } } as ChangeEvent<HTMLInputElement> }
const file = new File(['audio'], 'intro.mp3', { type: 'audio/mpeg' })

beforeEach(() => { vi.clearAllMocks(); workspaceId = 'workspace-one'; attemptId = 0 })

test('failed creation retains fields, files and stable attempt for explicit retry without footer-covering toast', async () => {
  const onOpenChange = vi.fn()
  const onSubmit = vi.fn().mockRejectedValueOnce(new Error('Save is unavailable')).mockResolvedValueOnce(undefined)
  const runtime = new HookRuntime((open: boolean) => useBroadcastForm({ onOpenChange, onSubmit, open }))
  runtime.render(true)
  runtime.rerender().actions.changeTitle(titleChange('  My broadcast  '))
  await runtime.rerender().actions.addFiles({ acceptedFiles: [file], rejections: [] })
  await runtime.rerender().actions.submit()
  expect(runtime.rerender().state).toMatchObject({ title: '  My broadcast  ', isSubmitting: false, saveError: { title: "Couldn't create broadcast", description: 'Save is unavailable' }, items: [expect.objectContaining({ file })] })
  const first = onSubmit.mock.calls[0][0] as BroadcastFormSubmit
  await runtime.rerender().actions.submit()
  const second = onSubmit.mock.calls[1][0] as BroadcastFormSubmit
  expect(first.attempt).toBe(second.attempt)
  expect(first.items[0].key).toBe(second.items[0].key)
  expect(second.title).toBe('My broadcast')
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
  expect(toast).not.toHaveBeenCalled()
  runtime.unmount()
})

test('an unconfirmed save locks the original draft until the prior creation is resolved', async () => {
  const onSubmit = vi.fn().mockRejectedValueOnce(new BroadcastCreationPendingError())
    .mockRejectedValueOnce(new Error('The original upload expired'))
  const runtime = new HookRuntime((open: boolean) => useBroadcastForm({ onOpenChange: vi.fn(), onSubmit, open }))
  runtime.render(true)
  runtime.rerender().actions.changeTitle(titleChange('Original Audio'))
  await runtime.rerender().actions.addFiles({ acceptedFiles: [file], rejections: [] })
  await runtime.rerender().actions.submit()
  const pending = runtime.rerender()
  expect(pending.state).toMatchObject({ isEditingLocked: true, kind: 'audio', saveError: { title: 'Broadcast save unconfirmed' } })
  expect(pending.meta.submitLabel).toBe('Retry previous save')
  pending.actions.changeKind('video')
  pending.actions.changeTitle(titleChange('Changed'))
  expect(runtime.rerender().state).toMatchObject({ title: 'Original Audio', kind: 'audio', items: [expect.objectContaining({ file })] })
  await runtime.rerender().actions.submit()
  expect(runtime.rerender().state.isEditingLocked).toBe(false)
  expect(runtime.rerender().meta.submitLabel).toBe('Create broadcast')
  runtime.rerender().actions.changeKind('video')
  expect(runtime.rerender().state).toMatchObject({ title: 'Original Audio', kind: 'video' })
  runtime.unmount()
})

test('pending creation rejects duplicate submits and suppresses completion after workspace change', async () => {
  let resolve: () => void = () => undefined
  const onSubmit = vi.fn(() => new Promise<void>(complete => { resolve = complete }))
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((open: boolean) => useBroadcastForm({ onOpenChange, onSubmit, open }))
  runtime.render(true)
  runtime.rerender().actions.changeTitle(titleChange('Old workspace'))
  await runtime.rerender().actions.addFiles({ acceptedFiles: [file], rejections: [] })
  const pending = runtime.rerender().actions.submit()
  await runtime.rerender().actions.submit()
  expect(onSubmit).toHaveBeenCalledOnce()
  const first = onSubmit.mock.calls[0][0] as BroadcastFormSubmit
  workspaceId = 'workspace-two'
  runtime.rerender()
  expect(first.signal?.aborted).toBe(true)
  resolve()
  await pending
  expect(runtime.rerender().state).toMatchObject({ title: '', items: [], isSubmitting: false, saveError: null })
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
  expect(discardAttempt).toHaveBeenCalledWith(first.attempt, { workspaceId: 'workspace-one', kind: 'audio' })
  runtime.unmount()
})

test('closing and starting a new form gives the next creation a fresh identity', async () => {
  const onSubmit = vi.fn().mockRejectedValue(new Error('Offline'))
  const runtime = new HookRuntime((open: boolean) => useBroadcastForm({ onOpenChange: vi.fn(), onSubmit, open }))
  runtime.render(true)
  runtime.rerender().actions.changeTitle(titleChange('First'))
  await runtime.rerender().actions.addFiles({ acceptedFiles: [file], rejections: [] })
  await runtime.rerender().actions.submit()
  const first = onSubmit.mock.calls[0][0] as BroadcastFormSubmit
  runtime.render(false)
  runtime.render(true)
  runtime.rerender().actions.changeTitle(titleChange('Second'))
  await runtime.rerender().actions.addFiles({ acceptedFiles: [file], rejections: [] })
  await runtime.rerender().actions.submit()
  const second = onSubmit.mock.calls[1][0] as BroadcastFormSubmit
  expect(second.attempt).not.toBe(first.attempt)
  expect(second.items[0].key).not.toBe(first.items[0].key)
  runtime.unmount()
})
