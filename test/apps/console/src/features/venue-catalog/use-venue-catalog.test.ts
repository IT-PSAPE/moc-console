import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

let workspace = 'workspace'
const toast = vi.fn()
const create = vi.fn()
const rename = vi.fn()
const venue = { id: 'venue', name: 'Hall', active: true, description: null }
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/form/use-managed-option-picker', async () => await import('../../../../../../packages/ui/src/components/form/use-managed-option-picker'))
vi.doMock('../../../../../../apps/console/src/hooks/use-create-intent', () => ({ useCreateIntent: vi.fn() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspace, role: { can_create: true, can_update: true } }) }))
vi.doMock('../../../../../../apps/console/src/features/venues/use-managed-venue-option-resource', () => ({ useManagedVenueOptions: () => ({ options: [venue], create, rename, changeActive: vi.fn(), load: vi.fn() }) }))
const { useVenueCatalog } = await import('../../../../../../apps/console/src/features/venue-catalog/use-venue-catalog')
function change(value: string): React.ChangeEvent<HTMLInputElement> { return { currentTarget: { value } } as React.ChangeEvent<HTMLInputElement> }
beforeEach(() => { vi.resetAllMocks(); workspace = 'workspace' })

test('venue creation reports an inline error, retains its name and can retry', async () => {
  create.mockRejectedValueOnce(new Error('Offline'))
  const runtime = new HookRuntime(useVenueCatalog)
  runtime.render()
  runtime.rerender().actions.openCreate()
  runtime.rerender().actions.changeNewName(change('Retained hall'))
  await runtime.rerender().actions.create()
  expect(runtime.rerender().state).toMatchObject({ createOpen: true, newName: 'Retained hall', saving: false, createError: { title: "Couldn't add venue", description: 'Offline' } })
  expect(toast).not.toHaveBeenCalled()
  await runtime.rerender().actions.create()
  expect(create).toHaveBeenCalledTimes(2)
  expect(runtime.rerender().state.createOpen).toBe(false)
  runtime.unmount()
})

test('pending rename blocks stale input and duplicate submissions', async () => {
  let release: () => void = () => undefined
  rename.mockReturnValueOnce(new Promise<void>(resolve => { release = resolve }))
  const runtime = new HookRuntime(useVenueCatalog)
  runtime.render()
  runtime.rerender().actions.beginEditFor(venue)()
  runtime.rerender().actions.changeEditName(change('Submitted A'))
  const actions = runtime.rerender().actions
  actions.saveEditFor(venue)()
  actions.changeEditName(change('Rejected B'))
  actions.saveEditFor(venue)()
  expect(runtime.rerender().state).toMatchObject({ editName: 'Submitted A', saving: true })
  expect(rename).toHaveBeenCalledOnce()
  release()
  await new Promise(resolve => setImmediate(resolve))
  expect(runtime.rerender().state.editingId).toBe(null)
  runtime.unmount()
})

test('an old create completion cannot close the next workspace form or publish feedback', async () => {
  let release: () => void = () => undefined
  create.mockReturnValueOnce(new Promise<void>(resolve => { release = resolve }))
  const runtime = new HookRuntime(useVenueCatalog)
  runtime.render()
  runtime.rerender().actions.openCreate()
  runtime.rerender().actions.changeNewName(change('Old hall'))
  const saving = runtime.rerender().actions.create()
  workspace = 'other'
  runtime.rerender()
  runtime.rerender().actions.openCreate()
  runtime.rerender().actions.changeNewName(change('New hall'))
  release()
  await saving
  expect(runtime.rerender().state).toMatchObject({ createOpen: true, newName: 'New hall', saving: false })
  expect(toast).not.toHaveBeenCalled()
  runtime.unmount()
})
