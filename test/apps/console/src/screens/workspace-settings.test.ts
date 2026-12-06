import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../helpers/async'
import type { Workspace } from '../../../../../packages/types/src/workspace'
const initial = { id: 'one', name: 'Original', slug: 'original', description: null }
let workspaces = [initial]
let currentWorkspaceId = 'one'
const refresh = vi.fn()
const updateWorkspace = vi.fn<(id: string, updates: { name: string }) => Promise<Workspace>>()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ workspaces, currentWorkspaceId, refresh, role: { can_manage_roles: true } }) }))
vi.doMock('../../../../../apps/console/src/data/mutate-workspace', () => ({ updateWorkspace }))
const { useWorkspaceSettings } = await import('../../../../../apps/console/src/screens/account/settings/use-workspace-settings')
beforeEach(() => { vi.resetAllMocks(); workspaces = [initial]; currentWorkspaceId = 'one' })

test('workspace refresh after save preserves newer typing and allows saving it next', async () => {
  const pending = deferred<Workspace>(); updateWorkspace.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...initial, name: 'Typed B' })
  refresh.mockImplementation(async () => { workspaces = [{ ...initial, name: updateWorkspace.mock.calls.length === 1 ? 'Submitted A' : 'Typed B' }] })
  const runtime = new HookRuntime(useWorkspaceSettings); runtime.render(undefined)
  runtime.rerender().actions.setName('Submitted A'); const saving = runtime.rerender().actions.save(); await settle()
  runtime.rerender().actions.setName('Typed B')
  pending.resolve({ ...initial, name: 'Submitted A' }); expect(await saving).toBe(false)
  expect(runtime.rerender().state.name).toBe('Typed B')
  expect(runtime.rerender().meta.hasChanges).toBe(true)
  expect(await runtime.rerender().actions.save()).toBe(true)
  expect(updateWorkspace.mock.calls[1][1]).toEqual({ name: 'Typed B' })
  expect(runtime.rerender().meta.hasChanges).toBe(false)
  runtime.unmount()
})

test('failed save retains draft and retry succeeds without duplicate in-flight writes', async () => {
  let rejectSave: (error: Error) => void = () => undefined
  const promise = new Promise<Workspace>((_resolve, reject) => { rejectSave = reject })
  updateWorkspace.mockReturnValueOnce(promise).mockResolvedValueOnce({ ...initial, name: 'Draft' })
  refresh.mockImplementation(async () => { workspaces = [{ ...initial, name: 'Draft' }] })
  const runtime = new HookRuntime(useWorkspaceSettings); runtime.render(undefined); runtime.rerender().actions.setName('Draft')
  const actions = runtime.rerender().actions
  const first = actions.save(); expect(await actions.save()).toBe(false); expect(updateWorkspace).toHaveBeenCalledTimes(1)
  rejectSave(new Error('Offline')); expect(await first).toBe(false)
  expect(runtime.rerender().state).toMatchObject({ name: 'Draft', isSaving: false, saveError: { description: 'Offline' } })
  expect(await runtime.rerender().actions.save()).toBe(true); expect(runtime.rerender().state.saveError).toBeNull()
  runtime.unmount()
})

test('obsolete workspace completion cannot refresh after switching workspace', async () => {
  const pending = deferred<Workspace>(); updateWorkspace.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime(useWorkspaceSettings); runtime.render(undefined); runtime.rerender().actions.setName('Submitted')
  const saving = runtime.rerender().actions.save()
  currentWorkspaceId = 'two'; workspaces = [{ ...initial, id: 'two', name: 'Other' }]; runtime.rerender(); runtime.rerender().actions.setName('New draft')
  pending.resolve({ ...initial, name: 'Submitted' }); await saving
  expect(refresh).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ name: 'New draft', isSaving: false })
  runtime.unmount()
})

test('a stale directory refresh cannot replace the authoritative name returned by save', async () => {
  updateWorkspace.mockResolvedValueOnce({ ...initial, name: 'Saved' })
  const runtime = new HookRuntime(useWorkspaceSettings); runtime.render(undefined); runtime.rerender().actions.setName('Saved')
  await runtime.rerender().actions.save()
  expect(runtime.rerender().state.name).toBe('Saved')
  expect(runtime.rerender().meta.hasChanges).toBe(false)
  runtime.rerender().actions.setName('Next draft')
  runtime.rerender().actions.discard()
  expect(runtime.rerender().state.name).toBe('Saved')
  runtime.unmount()
})

test('an empty name is rejected inline without calling the API and clears when typing resumes', async () => {
  const runtime = new HookRuntime(useWorkspaceSettings); runtime.render(undefined)
  runtime.rerender().actions.setName('   ')
  expect(await runtime.rerender().actions.save()).toBe(false)
  expect(updateWorkspace).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ validationError: 'Enter a workspace name.', saveError: null })
  runtime.rerender().actions.setName('Renamed')
  expect(runtime.rerender().state.validationError).toBeNull()
  runtime.unmount()
})
