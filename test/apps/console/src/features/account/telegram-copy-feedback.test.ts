import * as React from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
const toast = vi.fn()
const refreshProfile = vi.fn().mockResolvedValue(undefined)
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ refreshProfile }) }))
const { useTelegramLink } = await import('../../../../../../apps/console/src/features/account/use-telegram-link')
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('repeated Telegram copy keeps feedback for the most recent copy and clears timers on unmount', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('window', { setTimeout, clearTimeout })
  vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
  const runtime = new HookRuntime(() => useTelegramLink('user', null)); runtime.render(undefined)
  await runtime.rerender().actions.copy('url', 'https://example.test')
  vi.advanceTimersByTime(1000)
  await runtime.rerender().actions.copy('url', 'https://example.test')
  vi.advanceTimersByTime(500)
  expect(runtime.rerender().state.copied).toBe('url')
  vi.advanceTimersByTime(1000)
  expect(runtime.rerender().state.copied).toBeNull()
  await runtime.rerender().actions.copy('command', '/start token')
  runtime.unmount(); expect(vi.getTimerCount()).toBe(0)
})
