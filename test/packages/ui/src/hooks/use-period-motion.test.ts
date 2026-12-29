import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { usePeriodMotion } = await import('../../../../../packages/ui/src/hooks/use-period-motion')

let duration: string
const animate = vi.fn()
const container = { current: { querySelectorAll: () => [{ animate }] } as unknown as HTMLElement }

function useMonth({ period }: { period: number }): void { usePeriodMotion(container, '[data-week]', period) }

beforeEach(() => {
    animate.mockClear()
    duration = '220ms'
    vi.stubGlobal('document', { documentElement: {} })
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) => name.includes('duration') ? duration : ' ease-out' }))
})
afterEach(() => vi.unstubAllGlobals())

test('slides in from the direction of travel and stays still otherwise', () => {
    const runtime = new HookRuntime(useMonth)
    runtime.render({ period: 5 })
    expect(animate).not.toHaveBeenCalled()
    runtime.render({ period: 6 })
    expect(animate).toHaveBeenLastCalledWith([{ opacity: 0.2, translate: '1.5rem' }, { opacity: 1, translate: '0' }], { duration: 220, easing: 'ease-out' })
    runtime.render({ period: 4 })
    expect(animate).toHaveBeenLastCalledWith([{ opacity: 0.2, translate: '-1.5rem' }, { opacity: 1, translate: '0' }], expect.anything())
    runtime.render({ period: 4 })
    expect(animate).toHaveBeenCalledTimes(2)
})

test('reads minified tokens and respects reduced motion', () => {
    const runtime = new HookRuntime(useMonth)
    runtime.render({ period: 1 })
    duration = '.22s'
    runtime.render({ period: 2 })
    expect(animate).toHaveBeenLastCalledWith(expect.anything(), { duration: 220, easing: 'ease-out' })
    duration = '0ms'
    runtime.render({ period: 3 })
    expect(animate).toHaveBeenCalledOnce()
})
