import { deferred, settle } from '../../../../helpers/async'
import type { MoCSession } from '@moc/sdk/auth'
import type { User as Profile } from '@moc/types/requests/assignee'
import { MocApiError } from '@moc/sdk/error'
import * as React from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../broadcast/src/features/test-hook-runtime'

const getSession = vi.fn<() => Promise<MoCSession | null>>()
const getProfile = vi.fn<() => Promise<Profile | null>>(async () => null)
const signOut = vi.fn<() => Promise<{ error: Error | null }>>(async () => ({ error: null }))
const disableWebPush = vi.fn<() => Promise<void>>(async () => undefined)
const reconcileWebPushOwner = vi.fn<(userId: string | null) => Promise<void>>(async () => undefined)
vi.doMock('../../../../../apps/console/src/data/web-push', () => ({
  reconcileWebPushOwner, disableWebPush,
}))
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../apps/console/src/lib/moc-client', () => ({
  moc: {
    auth: { getSession, signOut }, users: { getProfile }, workspaces: {},
  },
}))

const { AuthProvider } = await import('../../../../../apps/console/src/lib/auth-context')
const { getCurrentWorkspaceId, setCurrentWorkspaceIdMirror, clearCurrentWorkspaceCache } = await import('../../../../../apps/console/src/data/current-workspace')
const { getWorkspaceResourceState, setWorkspaceResourceData } = await import('../../../../../apps/console/src/data/workspace-resource-cache')
const { observePlatformRequest } = await import('../../../../../apps/console/src/lib/platform-session-failure')
type AuthValue = ReturnType<typeof import('../../../../../apps/console/src/lib/auth-context').useAuth>

function session(userId: string): MoCSession {
  return {
    id: `session-${userId}`, userId, expiresAt: '2027-01-01T00:00:00Z',
    user: { id: userId, email: `${userId}@example.com`, name: userId, surname: '', emailVerified: true, image: null },
  }
}

function profile(userId: string, name: string): Profile {
  return { id: userId, name, surname: '', email: `${userId}@example.com`, telegramChatId: null, avatarUrl: null, currentDuty: null, statusMessage: null }
}

function authValue(runtime: HookRuntime<{ children: React.ReactNode }, React.JSX.Element>): AuthValue {
  return runtime.rerender().props.value as AuthValue
}

describe('authentication lifecycle', () => {
  const runtimes: Array<HookRuntime<{ children: React.ReactNode }, React.JSX.Element>> = []
  let browser: EventTarget

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    clearCurrentWorkspaceCache()
    getSession.mockResolvedValue(session('alice'))
    getProfile.mockReset().mockResolvedValue(null)
    signOut.mockReset().mockResolvedValue({ error: null })
    disableWebPush.mockReset().mockResolvedValue(undefined)
    browser = Object.assign(new EventTarget(), { location: new URL('https://console.example.com/login') })
    vi.stubGlobal('window', browser)
    vi.stubGlobal('BroadcastChannel', undefined)
  })

  afterEach(() => {
    for (const runtime of runtimes.splice(0)) runtime.unmount()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  async function mount() {
    const runtime = new HookRuntime(AuthProvider)
    runtimes.push(runtime)
    runtime.render({ children: null })
    await settle()
    return runtime
  }

  test('preserves the selected workspace when focus refreshes the same account', async () => {
    getProfile.mockResolvedValueOnce(profile('alice', 'Original name')).mockResolvedValueOnce(profile('alice', 'Updated elsewhere'))
    const runtime = await mount()
    expect(authValue(runtime).profile?.name).toBe('Original name')
    setCurrentWorkspaceIdMirror('selected-workspace')
    setWorkspaceResourceData('selected-workspace', 'requests', ['cached'])
    browser.dispatchEvent(new Event('focus'))
    await settle()

    expect(authValue(runtime).user?.id).toBe('alice')
    expect(authValue(runtime).profile?.name).toBe('Updated elsewhere')
    expect(getProfile).toHaveBeenCalledTimes(2)
    expect(await getCurrentWorkspaceId()).toBe('selected-workspace')
    expect(getWorkspaceResourceState('selected-workspace', 'requests').data).toEqual(['cached'])
  })


  test.each([
    new TypeError('Failed to fetch'),
    new MocApiError('Service unavailable', { status: 502, code: 'unavailable' }),
  ])('keeps established session and workspace data when a refresh fails: %s', async (failure) => {
    const runtime = await mount()
    const established = authValue(runtime).session
    setCurrentWorkspaceIdMirror('selected-workspace')
    setWorkspaceResourceData('selected-workspace', 'requests', ['cached'])
    getSession.mockRejectedValueOnce(failure)
    browser.dispatchEvent(new Event('focus'))
    await settle()

    expect(authValue(runtime).session).toBe(established)
    expect(authValue(runtime).user?.id).toBe('alice')
    expect(authValue(runtime).restoreError).toBe(failure)
    expect(authValue(runtime).loading).toBe(false)
    expect(await getCurrentWorkspaceId()).toBe('selected-workspace')
    expect(getWorkspaceResourceState('selected-workspace', 'requests').data).toEqual(['cached'])
    expect(reconcileWebPushOwner).not.toHaveBeenCalledWith(null)

    browser.dispatchEvent(new Event('focus'))
    await settle()
    expect(authValue(runtime).restoreError).toBeNull()
  })

  test('keeps the session mounted and reports busy while manually retrying a background failure', async () => {
    const runtime = await mount()
    const established = authValue(runtime).session
    getSession.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    browser.dispatchEvent(new Event('focus'))
    await settle()
    const pending = deferred<MoCSession | null>()
    getSession.mockReturnValueOnce(pending.promise)

    authValue(runtime).retrySession()
    expect(authValue(runtime)).toMatchObject({ loading: false, isRefreshingSession: true })
    expect(authValue(runtime).session).toBe(established)
    expect(authValue(runtime).restoreError).toBeInstanceOf(TypeError)
    pending.resolve(session('alice'))
    await settle()

    expect(authValue(runtime)).toMatchObject({ loading: false, isRefreshingSession: false, restoreError: null })
  })

  test('exposes an initial restore failure and recovers through retry', async () => {
    const failure = new TypeError('Failed to fetch')
    getSession.mockRejectedValueOnce(failure)
    const runtime = await mount()

    expect(authValue(runtime)).toMatchObject({ session: null, loading: false, restoreError: failure })
    expect(reconcileWebPushOwner).not.toHaveBeenCalled()
    authValue(runtime).retrySession()
    expect(authValue(runtime).loading).toBe(true)
    await settle()

    expect(authValue(runtime).user?.id).toBe('alice')
    expect(authValue(runtime).loading).toBe(false)
    expect(authValue(runtime).restoreError).toBeNull()
  })

  test.each([401, 403])('expires an established session on explicit HTTP %i rejection', async (status) => {
    const runtime = await mount()
    setWorkspaceResourceData('shared-workspace', 'requests', ['private'])
    getSession.mockRejectedValueOnce(new MocApiError('Not authorized', { status, code: 'unauthorized' }))
    browser.dispatchEvent(new Event('focus'))
    await settle()

    expect(authValue(runtime)).toMatchObject({ session: null, user: null, profile: null, restoreError: null })
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toBeUndefined()
    expect(reconcileWebPushOwner).toHaveBeenCalledWith(null)
  })

  test('expires an established session when the server confirms it is absent', async () => {
    const runtime = await mount()
    setWorkspaceResourceData('shared-workspace', 'requests', ['private'])
    getSession.mockResolvedValueOnce(null)
    browser.dispatchEvent(new Event('focus'))
    await settle()

    expect(authValue(runtime).session).toBeNull()
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toBeUndefined()
  })

  test('checks the session after concurrent operation 401s and clears protected data only on confirmed expiration', async () => {
    const runtime = await mount()
    setCurrentWorkspaceIdMirror('workspace-a')
    setWorkspaceResourceData('workspace-a', 'requests', ['private'])
    const firstRead = observePlatformRequest('workspace-a')
    const secondRead = observePlatformRequest(undefined)
    const failure = new MocApiError('Sign in required', { status: 401, code: 'unauthenticated' })
    const check = deferred<MoCSession | null>()
    getSession.mockReturnValueOnce(check.promise)
    firstRead.reportFailure(failure)
    secondRead.reportFailure(failure)
    expect(getSession).toHaveBeenCalledTimes(2)
    expect(authValue(runtime).user?.id).toBe('alice')
    expect(getWorkspaceResourceState('workspace-a', 'requests').data).toEqual(['private'])

    check.resolve(null)
    await settle()
    expect(authValue(runtime)).toMatchObject({ session: null, user: null, profile: null })
    expect(getWorkspaceResourceState('workspace-a', 'requests').data).toBeUndefined()
    expect(firstRead.isCurrent()).toBe(false)
    expect(secondRead.isCurrent()).toBe(false)
  })

  test('keeps an established session when a 401 check fails temporarily or confirms the same session', async () => {
    const runtime = await mount()
    setCurrentWorkspaceIdMirror('workspace-a')
    setWorkspaceResourceData('workspace-a', 'requests', ['working data'])
    const read = observePlatformRequest('workspace-a')
    const outage = new MocApiError('Service unavailable', { status: 503, code: 'auth_unavailable' })
    const unauthorized = new MocApiError('Sign in required', { status: 401, code: 'unauthenticated' })
    read.reportFailure(outage)
    read.reportFailure(new MocApiError('Reconnect provider', { status: 401, code: 'reauth_required' }))
    expect(getSession).toHaveBeenCalledOnce()

    getSession.mockRejectedValueOnce(outage)
    read.reportFailure(unauthorized)
    await settle()
    expect(authValue(runtime)).toMatchObject({ user: { id: 'alice' }, restoreError: outage })
    expect(getWorkspaceResourceState('workspace-a', 'requests').data).toEqual(['working data'])

    getSession.mockResolvedValueOnce({ ...session('alice'), expiresAt: '2027-01-02T00:00:00Z' })
    read.reportFailure(unauthorized)
    await settle()
    expect(authValue(runtime)).toMatchObject({ user: { id: 'alice' }, restoreError: null })
    expect(getWorkspaceResourceState('workspace-a', 'requests').data).toEqual(['working data'])
    expect(read.isCurrent()).toBe(true)
    expect(getProfile).toHaveBeenCalledOnce()
  })

  test('ignores operation failures from a previous workspace selection or replaced session', async () => {
    const runtime = await mount()
    setCurrentWorkspaceIdMirror('workspace-a')
    const oldWorkspaceRead = observePlatformRequest('workspace-a')
    const oldSessionRead = observePlatformRequest(undefined)
    const failure = new MocApiError('Sign in required', { status: 401, code: 'unauthenticated' })

    setCurrentWorkspaceIdMirror('workspace-b')
    oldWorkspaceRead.reportFailure(failure)
    expect(oldWorkspaceRead.isCurrent()).toBe(true)
    expect(getSession).toHaveBeenCalledOnce()

    getSession.mockResolvedValueOnce({ ...session('alice'), id: 'new-session-for-alice' })
    browser.dispatchEvent(new Event('focus'))
    await settle()
    oldSessionRead.reportFailure(failure)
    expect(oldSessionRead.isCurrent()).toBe(false)
    expect(getSession).toHaveBeenCalledTimes(2)
    expect(authValue(runtime).session?.id).toBe('new-session-for-alice')
  })

  test('ignores a stale refresh rejection after a newer session succeeds', async () => {
    const runtime = await mount()
    const pending = deferred<MoCSession | null>()
    async function rejectStaleSession(): Promise<MoCSession | null> {
      await pending.promise
      throw new MocApiError('Expired', { status: 401, code: 'unauthorized' })
    }
    getSession.mockReturnValueOnce(rejectStaleSession()).mockResolvedValueOnce(session('bob'))
    browser.dispatchEvent(new Event('focus'))
    browser.dispatchEvent(new Event('focus'))
    await settle()
    pending.resolve(null)
    await settle()

    expect(authValue(runtime).user?.id).toBe('bob')
    expect(authValue(runtime).restoreError).toBeNull()
  })

  test('does not restore an in-flight session after signing out', async () => {
    const runtime = await mount()
    const pending = deferred<MoCSession | null>()
    getSession.mockReturnValueOnce(pending.promise)
    browser.dispatchEvent(new Event('focus'))
    await authValue(runtime).signOut()
    pending.resolve(session('alice'))
    await settle()

    expect(authValue(runtime).session).toBeNull()
    expect(authValue(runtime).user).toBeNull()
  })

  test.each(['returned', 'thrown'] as const)('keeps a failed sign-out retryable when the error is %s', async (failureMode) => {
    const postMessage = vi.fn()
    vi.stubGlobal('BroadcastChannel', vi.fn(function () { return { postMessage, close: vi.fn(), onmessage: null } }))
    const runtime = await mount()
    const established = authValue(runtime).session
    setCurrentWorkspaceIdMirror('selected-workspace')
    setWorkspaceResourceData('selected-workspace', 'requests', ['draft'])
    const failure = new Error('Temporarily unavailable')
    if (failureMode === 'returned') signOut.mockResolvedValueOnce({ error: failure })
    else signOut.mockRejectedValueOnce(failure)

    expect(await authValue(runtime).signOut()).toBe('active')
    expect(getSession).toHaveBeenCalledTimes(2)
    expect(authValue(runtime)).toMatchObject({ session: established, user: established?.user, loading: false, isRefreshingSession: false })
    expect(await getCurrentWorkspaceId()).toBe('selected-workspace')
    expect(getWorkspaceResourceState('selected-workspace', 'requests').data).toEqual(['draft'])
    expect(postMessage).not.toHaveBeenCalled()
    expect(disableWebPush).toHaveBeenCalledWith({ signingOut: true, signal: expect.any(AbortSignal) })
    expect(reconcileWebPushOwner).toHaveBeenLastCalledWith('alice')

    browser.dispatchEvent(new Event('focus'))
    await settle()
    expect(getSession).toHaveBeenCalledTimes(3)
    expect(await authValue(runtime).signOut()).toBe('signed-out')
    expect(authValue(runtime)).toMatchObject({ session: null, user: null, profile: null })
    expect(getWorkspaceResourceState('selected-workspace', 'requests').data).toBeUndefined()
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'session-changed' })
  })

  test('ignores a stale refresh after failed sign-out and releases its busy state', async () => {
    const runtime = await mount()
    const established = authValue(runtime).session
    const pending = deferred<MoCSession | null>()
    getSession.mockReturnValueOnce(pending.promise)
    browser.dispatchEvent(new Event('focus'))
    signOut.mockResolvedValueOnce({ error: new Error('Temporarily unavailable') })

    await authValue(runtime).signOut()
    pending.resolve(session('bob'))
    await settle()
    expect(authValue(runtime)).toMatchObject({ session: established, isRefreshingSession: false })

    browser.dispatchEvent(new Event('focus'))
    await settle()
    expect(getSession).toHaveBeenCalledTimes(4)
    expect(authValue(runtime).user?.id).toBe('alice')
  })

  test('revokes the session while push cleanup is pending', async () => {
    const runtime = await mount()
    const pendingCleanup = deferred<void>()
    const pendingSignOut = deferred<{ error: Error | null }>()
    async function failCleanup(): Promise<void> {
      await pendingCleanup.promise
      throw new Error('Push cleanup failed')
    }
    disableWebPush.mockReturnValueOnce(failCleanup())
    signOut.mockReturnValueOnce(pendingSignOut.promise)
    const result = authValue(runtime).signOut()
    await settle()
    expect(signOut).toHaveBeenCalledOnce()
    browser.dispatchEvent(new Event('focus'))
    expect(getSession).toHaveBeenCalledOnce()

    pendingSignOut.resolve({ error: null })
    expect(await result).toBe('signed-out')
    expect(authValue(runtime).session).toBeNull()
    pendingCleanup.resolve(undefined)
    await settle()
  })

  test('confirms revoked authority when the sign-out response was lost', async () => {
    const postMessage = vi.fn()
    vi.stubGlobal('BroadcastChannel', vi.fn(function () { return { postMessage, close: vi.fn(), onmessage: null } }))
    const runtime = await mount()
    setWorkspaceResourceData('shared-workspace', 'requests', ['private'])
    const check = deferred<MoCSession | null>()
    signOut.mockResolvedValueOnce({ error: new TypeError('Failed to fetch') })
    getSession.mockReturnValueOnce(check.promise)

    const attempt = authValue(runtime).signOut()
    await settle()
    expect(getSession).toHaveBeenCalledTimes(2)
    expect(authValue(runtime).user?.id).toBe('alice')
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toEqual(['private'])
    check.resolve(null)

    expect(await attempt).toBe('signed-out')
    expect(authValue(runtime).session).toBeNull()
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toBeUndefined()
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'session-changed' })
  })

  test.each([
    new MocApiError('Service unavailable', { status: 503, code: 'auth_unavailable' }),
    new MocApiError('Request origin not allowed', { status: 403, code: 'untrusted_origin' }),
  ])('keeps the draft and exposes a retryable status when the sign-out check fails: %s', async (outage) => {
    const runtime = await mount()
    setWorkspaceResourceData('shared-workspace', 'requests', ['draft'])
    signOut.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    getSession.mockRejectedValueOnce(outage)

    expect(await authValue(runtime).signOut()).toBe('unverified')
    expect(authValue(runtime)).toMatchObject({ user: { id: 'alice' }, restoreError: outage, isRefreshingSession: false })
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toEqual(['draft'])

    getSession.mockResolvedValueOnce(null)
    authValue(runtime).retrySession()
    await settle()
    expect(authValue(runtime)).toMatchObject({ session: null, restoreError: null })
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toBeUndefined()
  })

  test('a reconciled sign-out adopts a replacement session without signing out the new account', async () => {
    const postMessage = vi.fn()
    vi.stubGlobal('BroadcastChannel', vi.fn(function () { return { postMessage, close: vi.fn(), onmessage: null } }))
    const runtime = await mount()
    setWorkspaceResourceData('shared-workspace', 'requests', ['alice-only'])
    signOut.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    getSession.mockResolvedValueOnce(session('bob'))
    getProfile.mockResolvedValueOnce(profile('bob', 'Current Bob'))

    expect(await authValue(runtime).signOut()).toBe('superseded')
    await settle()
    expect(authValue(runtime)).toMatchObject({ user: { id: 'bob' }, profile: { name: 'Current Bob' }, restoreError: null })
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toBeUndefined()
    expect(postMessage).not.toHaveBeenCalled()
  })

  test('can restore a session while local push ownership reconciliation is pending', async () => {
    const pending = deferred<void>()
    reconcileWebPushOwner.mockReturnValueOnce(pending.promise)
    const runtime = await mount()

    expect(authValue(runtime)).toMatchObject({ loading: false, user: { id: 'alice' } })
    pending.resolve(undefined)
  })

  test('only applies the latest overlapping session refresh', async () => {
    const runtime = await mount()
    const pending = deferred<MoCSession | null>()
    getSession.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(null)
    browser.dispatchEvent(new Event('focus'))
    browser.dispatchEvent(new Event('focus'))
    await settle()
    pending.resolve(session('alice'))
    await settle()

    expect(authValue(runtime).session).toBeNull()
  })

  test('clears cached workspace resources when the account changes', async () => {
    const runtime = await mount()
    setWorkspaceResourceData('shared-workspace', 'requests', ['alice-only'])
    getSession.mockResolvedValueOnce(session('bob'))
    browser.dispatchEvent(new Event('focus'))
    await settle()

    expect(authValue(runtime).user?.id).toBe('bob')
    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toBeUndefined()
  })

  test('clears cached workspace resources on sign-out', async () => {
    const runtime = await mount()
    setWorkspaceResourceData('shared-workspace', 'requests', ['private'])
    await authValue(runtime).signOut()

    expect(getWorkspaceResourceState('shared-workspace', 'requests').data).toBeUndefined()
  })

  test('does not let a held initial profile replace a newer save refresh for the same account', async () => {
    const initial = deferred<Profile | null>()
    getProfile.mockReturnValueOnce(initial.promise).mockResolvedValueOnce(profile('alice', 'Saved name'))
    const runtime = await mount()
    const current = authValue(runtime)
    expect(getProfile).toHaveBeenCalledOnce()

    await current.refreshProfile()
    expect(authValue(runtime).profile?.name).toBe('Saved name')
    initial.resolve(profile('alice', 'Old name'))
    await settle()
    expect(authValue(runtime).profile?.name).toBe('Saved name')
  })

  test('only applies the latest explicit profile refresh', async () => {
    const runtime = await mount()
    const current = authValue(runtime)
    await settle()
    const older = deferred<Profile | null>()
    getProfile.mockReturnValueOnce(older.promise).mockResolvedValueOnce(profile('alice', 'Newest name'))

    const oldRead = current.refreshProfile()
    await current.refreshProfile()
    older.resolve(profile('alice', 'Older name'))
    await oldRead
    expect(authValue(runtime).profile?.name).toBe('Newest name')
  })

  test('invalidates held profile reads across account changes, including a return to the same account', async () => {
    const initial = deferred<Profile | null>()
    getProfile.mockReturnValueOnce(initial.promise)
    const runtime = await mount()
    authValue(runtime)
    getSession.mockResolvedValueOnce(session('bob'))
    browser.dispatchEvent(new Event('focus'))
    await settle()
    authValue(runtime)
    await settle()
    getProfile.mockResolvedValueOnce(profile('alice', 'Current Alice'))
    browser.dispatchEvent(new Event('focus'))
    await settle()
    authValue(runtime)
    await settle()

    initial.resolve(profile('alice', 'Previous Alice'))
    await settle()
    expect(authValue(runtime).profile?.name).toBe('Current Alice')
  })

  test('invalidates an explicit profile refresh on logout', async () => {
    const runtime = await mount()
    const current = authValue(runtime)
    await settle()
    const pending = deferred<Profile | null>()
    getProfile.mockReturnValueOnce(pending.promise)
    const read = current.refreshProfile()

    await current.signOut()
    pending.resolve(profile('alice', 'Old account'))
    await read
    expect(authValue(runtime)).toMatchObject({ user: null, profile: null })
  })
})
