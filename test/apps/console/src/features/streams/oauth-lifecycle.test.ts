import * as React from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../broadcast/src/features/test-hook-runtime'
import { deferred } from '../../../../../helpers/async'
import type { IntegrationProvider } from '@moc/sdk/integrations'

let userId = 'alice'
let sessionId = 'alice-session'
let workspaceId = 'workspace-a'
const startOAuth = vi.fn(async () => ({ state: 'youtube.server-state', generation: 'generation' }))
const exchangeYouTubeCode = vi.fn(async () => ({ generation: 'generation' }))
const exchangeZoomCode = vi.fn(async () => ({ generation: 'generation' }))
const assign = vi.fn()
const toast = vi.fn()
const replaceState = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: userId }, session: { id: sessionId } }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
vi.doMock('../../../../../../apps/console/src/lib/moc-client', () => ({ moc: { integrations: { startOAuth, exchangeYouTubeCode, exchangeZoomCode } } }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
const { captureOAuthRedirect, readOAuthAttempt, saveOAuthAttempt, takeOAuthCallback } = await import('../../../../../../apps/console/src/lib/oauth-attempt')
const { useProviderOAuth } = await import('../../../../../../apps/console/src/features/streams/use-provider-oauth')
const { setWorkspaceResourceData, workspaceResourceKey } = await import('../../../../../../apps/console/src/data/workspace-resource-cache')
const { queryClient } = await import('../../../../../../apps/console/src/lib/query-client')
const runtimes: Array<HookRuntime<object, ReturnType<typeof useProviderOAuth>>> = []

function setUrl(url: string): void {
  vi.stubGlobal('window', { location: Object.assign(new URL(url), { assign }), history: { replaceState } })
}

function seed(provider: IntegrationProvider): void {
  saveOAuthAttempt(provider, { state: `${provider}.server-state`, generation: 'generation', workspaceId: 'workspace-a', userId: 'alice', sessionId: 'alice-session', redirectUri: 'https://console.test/account/settings' })
}

function mount(provider: IntegrationProvider): HookRuntime<object, ReturnType<typeof useProviderOAuth>> {
  const configuration = { provider, label: provider, authorizeUrl: 'https://provider.test/authorize', parameters: { client_id: 'client', redirect_uri: 'https://console.test/account/settings' } }
  function render(): ReturnType<typeof useProviderOAuth> { return useProviderOAuth(configuration) }
  const runtime = new HookRuntime(render)
  runtimes.push(runtime)
  runtime.render({})
  return runtime
}

beforeEach(() => {
  vi.clearAllMocks()
  queryClient.clear()
  userId = 'alice'; sessionId = 'alice-session'; workspaceId = 'workspace-a'
  const storage = new Map<string, string>()
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) })
  setUrl('https://console.test/account/settings')
})

afterEach(() => {
  for (const runtime of runtimes.splice(0)) runtime.unmount()
  vi.unstubAllGlobals()
})

describe.each(['youtube', 'zoom'] as const)('%s OAuth lifetime', provider => {
  test('starts a server-bound attempt before navigating to provider consent', async () => {
    startOAuth.mockResolvedValueOnce({ state: `${provider}.new-state`, generation: 'new-generation' })
    await mount(provider).rerender().startOAuthFlow()
    expect(startOAuth).toHaveBeenCalledWith(provider, 'workspace-a', 'https://console.test/account/settings', expect.any(AbortSignal))
    expect(readOAuthAttempt(provider)).toMatchObject({ workspaceId: 'workspace-a', userId: 'alice', sessionId: 'alice-session', generation: 'new-generation' })
    expect(new URL(String(assign.mock.calls[0]?.[0])).searchParams.get('state')).toBe(`${provider}.new-state`)
  })

  test('isolates a matching callback from the other abandoned provider', () => {
    seed('youtube'); seed('zoom')
    setUrl(`https://console.test/account/settings?code=valid&state=${provider}.server-state`)
    captureOAuthRedirect()
    expect(takeOAuthCallback(provider)?.result.code).toBe('valid')
    const other = provider === 'youtube' ? 'zoom' : 'youtube'
    expect(takeOAuthCallback(other)).toBeNull()
    expect(readOAuthAttempt(other)?.state).toBe(`${other}.server-state`)
    expect(String(replaceState.mock.calls[0]?.[2])).not.toContain('code=')
  })

  test('redeems only the initiating workspace after the visible workspace changes', async () => {
    seed(provider)
    setUrl(`https://console.test/account/settings?code=valid&state=${provider}.server-state`)
    captureOAuthRedirect()
    workspaceId = 'workspace-b'
    const resource = provider === 'youtube' ? 'youtube-connection' : 'zoom-connection'
    setWorkspaceResourceData('workspace-a', resource, { id: 'old-a' })
    setWorkspaceResourceData('workspace-b', resource, { id: 'existing-b' })
    const runtime = mount(provider)
    expect(await runtime.rerender().handleOAuthCallback()).toEqual({ connected: true, error: null, workspaceId: 'workspace-a', generation: 'generation' })
    expect(provider === 'youtube' ? exchangeYouTubeCode : exchangeZoomCode).toHaveBeenCalledExactlyOnceWith('valid', 'https://console.test/account/settings', 'workspace-a', `${provider}.server-state`)
    expect(queryClient.getQueryState(workspaceResourceKey('workspace-a', resource))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(workspaceResourceKey('workspace-b', resource))?.isInvalidated).toBe(false)
  })

  test.each(['actor', 'session'])('rejects callback when initiating %s changes', async changed => {
    seed(provider)
    setUrl(`https://console.test/account/settings?code=valid&state=${provider}.server-state`)
    captureOAuthRedirect()
    if (changed === 'actor') userId = 'bob'
    else sessionId = 'another-alice-session'
    const result = await mount(provider).rerender().handleOAuthCallback()
    expect(result.connected).toBe(false)
    expect(result.error).toContain('changed')
    expect(exchangeYouTubeCode).not.toHaveBeenCalled()
    expect(exchangeZoomCode).not.toHaveBeenCalled()
  })

  test('rejects state mismatch without consuming the valid attempt', async () => {
    seed(provider)
    setUrl(`https://console.test/account/settings?code=invalid&state=${provider}.wrong`)
    captureOAuthRedirect()
    const result = await mount(provider).rerender().handleOAuthCallback()
    expect(result.error).toContain('state mismatch')
    expect(readOAuthAttempt(provider)?.state).toBe(`${provider}.server-state`)
    expect(exchangeYouTubeCode).not.toHaveBeenCalled()
    expect(exchangeZoomCode).not.toHaveBeenCalled()
  })
})

test('a late start cannot redirect a different signed-in account', async () => {
  const pending = deferred<{ state: string; generation: string }>()
  startOAuth.mockReturnValueOnce(pending.promise)
  const runtime = mount('youtube')
  const starting = runtime.rerender().startOAuthFlow()
  userId = 'bob'
  runtime.rerender()
  pending.resolve({ state: 'youtube.server-state', generation: 'generation' })
  await starting
  expect(assign).not.toHaveBeenCalled()
  expect(readOAuthAttempt('youtube')).toBeNull()
})
