import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

const blocker = { state: 'unblocked', proceed: vi.fn(), reset: vi.fn() }
let requestWorkspaceChange: ((continuation: () => void) => void) | undefined
const registerNavigationGuard = vi.fn((guard: (continuation: () => void) => void) => {
  requestWorkspaceChange = guard
  return () => { if (requestWorkspaceChange === guard) requestWorkspaceChange = undefined }
})
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('react-router-dom', () => ({ useBlocker: () => blocker }))
vi.doMock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ registerNavigationGuard }) }))
vi.doMock('@moc/ui/hooks/use-before-unload-warning', () => ({ useBeforeUnloadWarning: vi.fn() }))
const { useUnsavedNavigationGuard } = await import('../../../../../apps/console/src/hooks/use-unsaved-navigation-guard')

beforeEach(() => {
  vi.clearAllMocks()
  blocker.state = 'unblocked'
  requestWorkspaceChange = undefined
})

test('a dirty local transition retains its exact destination across failed save and retry', async () => {
  const destination = vi.fn()
  const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  const runtime = new HookRuntime(() => useUnsavedNavigationGuard({ isDirty: true, save, discard: vi.fn() }))
  runtime.render().actions.requestContinue(destination)
  expect(runtime.rerender().state.isBlocked).toBe(true)
  await runtime.rerender().actions.saveAndContinue()
  expect(destination).not.toHaveBeenCalled()
  expect(runtime.rerender().state.isBlocked).toBe(true)
  await runtime.rerender().actions.saveAndContinue()
  expect(destination).toHaveBeenCalledOnce()
  expect(runtime.rerender().state.isBlocked).toBe(false)
  runtime.unmount()
})

test('cancel preserves workspace scope and discard approves the deferred switch', () => {
  const switchWorkspace = vi.fn()
  const discard = vi.fn()
  const runtime = new HookRuntime(() => useUnsavedNavigationGuard({ isDirty: true, save: vi.fn(), discard }))
  runtime.render()
  requestWorkspaceChange?.(switchWorkspace)
  expect(runtime.rerender().state.isBlocked).toBe(true)
  runtime.rerender().actions.cancel()
  expect(switchWorkspace).not.toHaveBeenCalled()
  expect(discard).not.toHaveBeenCalled()
  requestWorkspaceChange?.(switchWorkspace)
  runtime.rerender().actions.discardAndContinue()
  expect(discard).toHaveBeenCalledOnce()
  expect(switchWorkspace).toHaveBeenCalledOnce()
  runtime.unmount()
  expect(requestWorkspaceChange).toBeUndefined()
})

test('router transitions expose the same prompt and proceed only after approval', async () => {
  blocker.state = 'blocked'
  const save = vi.fn().mockResolvedValue(true)
  const runtime = new HookRuntime(() => useUnsavedNavigationGuard({ isDirty: true, save, discard: vi.fn() }))
  expect(runtime.render().state.isBlocked).toBe(true)
  await runtime.rerender().actions.saveAndContinue()
  expect(blocker.proceed).toHaveBeenCalledOnce()
  runtime.rerender().actions.cancel()
  expect(blocker.reset).toHaveBeenCalledOnce()
  runtime.unmount()
})


test('cancel during a save invalidates its deferred navigation', async () => {
  let resolveSave: (value: boolean) => void = () => undefined
  const save = vi.fn(() => new Promise<boolean>((resolve) => { resolveSave = resolve }))
  const destination = vi.fn()
  const runtime = new HookRuntime(() => useUnsavedNavigationGuard({ isDirty: true, save, discard: vi.fn() }))
  runtime.render().actions.requestContinue(destination)
  const saving = runtime.rerender().actions.saveAndContinue()
  runtime.rerender().actions.cancel()
  resolveSave(true)
  await saving
  expect(destination).not.toHaveBeenCalled()
  runtime.unmount()
})
