import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useDelayedVisibility } = await import('../../../../../packages/ui/src/hooks/use-delayed-visibility')

beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', { setTimeout, clearTimeout })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('stays hidden through a fast load and appears after the delay', () => {
    const runtime = new HookRuntime(() => useDelayedVisibility(250))
    expect(runtime.render({})).toBe(false)
    vi.advanceTimersByTime(249)
    expect(runtime.render({})).toBe(false)
    vi.advanceTimersByTime(1)
    expect(runtime.render({})).toBe(true)
})

test('never appears when the load finishes first', () => {
    const runtime = new HookRuntime(() => useDelayedVisibility(250))
    runtime.render({})
    runtime.unmount()
    vi.advanceTimersByTime(1000)
    expect(vi.getTimerCount()).toBe(0)
})
