import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { deferred } from '../../../../helpers/async'
import { createMockReactModule, HookRuntime } from '../../../broadcast/src/features/test-hook-runtime'

type SignOut = ReturnType<typeof import('../../../../../apps/console/src/lib/auth-context').useAuth>['signOut']
const signOut = vi.fn<SignOut>()
const toast = vi.fn()
const replace = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ signOut }) }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
const { useSignOut } = await import('../../../../../apps/console/src/hooks/use-sign-out')
const runtimes: Array<HookRuntime<object, ReturnType<typeof useSignOut>>> = []

beforeEach(() => {
  vi.clearAllMocks()
  signOut.mockResolvedValue('signed-out')
  vi.stubGlobal('window', { location: { replace } })
})

afterEach(() => {
  for (const runtime of runtimes.splice(0)) runtime.unmount()
  vi.unstubAllGlobals()
})

function mount(): HookRuntime<object, ReturnType<typeof useSignOut>> {
  const runtime = new HookRuntime(useSignOut)
  runtimes.push(runtime)
  runtime.render({})
  return runtime
}

test('keeps a failed logout on the current screen and allows a successful retry', async () => {
  signOut.mockResolvedValueOnce('active')
  const runtime = mount()

  await runtime.rerender().actions.signOut()

  expect(replace).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: "Couldn't log out", description: "You're still signed in. Please try again.", variant: 'error' })
  expect(runtime.rerender().state.isSigningOut).toBe(false)

  await runtime.rerender().actions.signOut()

  expect(signOut).toHaveBeenCalledTimes(2)
  expect(replace).toHaveBeenCalledExactlyOnceWith('/login')
})

test('waits for server confirmation and prevents another logout while it is pending', async () => {
  const pending = deferred<Awaited<ReturnType<SignOut>>>()
  signOut.mockReturnValueOnce(pending.promise)
  const runtime = mount()

  const result = runtime.rerender().actions.signOut()
  expect(runtime.rerender().state.isSigningOut).toBe(true)
  await runtime.rerender().actions.signOut()
  expect(signOut).toHaveBeenCalledOnce()
  expect(replace).not.toHaveBeenCalled()

  pending.resolve('signed-out')
  await result
  expect(replace).toHaveBeenCalledExactlyOnceWith('/login')
  expect(toast).not.toHaveBeenCalled()
})

test.each(['unverified', 'superseded'] as const)('keeps a %s outcome from announcing an active session or redirecting', async (outcome) => {
  signOut.mockResolvedValueOnce(outcome)
  const runtime = mount()
  await runtime.rerender().actions.signOut()

  expect(replace).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
  expect(runtime.rerender().state.isSigningOut).toBe(false)
})
