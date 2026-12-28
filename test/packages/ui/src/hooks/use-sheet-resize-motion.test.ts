import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useSheetResizeMotion } = await import('../../../../../packages/ui/src/hooks/use-sheet-resize-motion')

class TransitionStub { transitionProperty = 'height' }
let report: () => void
let duration: string
let running: unknown[]
const disconnect = vi.fn()

beforeEach(() => {
    duration = '0.42s'
    running = []
    disconnect.mockClear()
    vi.stubGlobal('CSSTransition', TransitionStub)
    vi.stubGlobal('getComputedStyle', () => ({ transitionDuration: duration, transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1), ease' }))
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { report = callback } observe() { report() } disconnect = disconnect })
})
afterEach(() => vi.unstubAllGlobals())

function mountSheet(enabled = true) {
    const motions: { playState: string; onfinish?: () => void; cancel: ReturnType<typeof vi.fn> }[] = []
    const sheet = {
        offsetHeight: 300,
        swiping: false,
        hasAttribute: () => sheet.swiping,
        getAnimations: vi.fn(() => running),
        animate: vi.fn(() => {
            const motion = { playState: 'running', cancel: vi.fn() }
            motions.push(motion)
            return motion
        }),
    }
    const runtime = new HookRuntime(useSheetResizeMotion)
    const observe = runtime.render(enabled) as (node: unknown) => (() => void) | undefined
    return { sheet, motions, stop: observe(sheet), resize(height: number) { sheet.offsetHeight = height; report() } }
}

test('moves the edge from the old height to the new one with the sheet curve', () => {
    const { sheet, resize } = mountSheet()
    expect(sheet.animate).not.toHaveBeenCalled()
    resize(480)
    expect(sheet.animate).toHaveBeenCalledExactlyOnceWith(
        [{ height: '300px', minHeight: 0 }, { height: '480px', minHeight: 0 }],
        { duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
    )
})

test('ignores the frames of its own motion and catches up with a later change when it ends', () => {
    const { sheet, motions, resize } = mountSheet()
    resize(480)
    resize(350)
    expect(sheet.animate).toHaveBeenCalledTimes(1)
    motions[0].playState = 'finished'
    sheet.offsetHeight = 520
    motions[0].onfinish?.()
    expect(sheet.animate).toHaveBeenLastCalledWith([{ height: '480px', minHeight: 0 }, { height: '520px', minHeight: 0 }], expect.anything())
})

test('follows content that is itself unfolding instead of adding a second motion', () => {
    const { sheet, resize } = mountSheet()
    running = [new TransitionStub()]
    resize(320)
    resize(480)
    expect(sheet.getAnimations).toHaveBeenCalledWith({ subtree: true })
    expect(sheet.animate).not.toHaveBeenCalled()
    running = []
    resize(481)
    expect(sheet.animate).not.toHaveBeenCalled()
})

test('stays still under a finger, with reduced motion, and when it is not a sheet', () => {
    const dragged = mountSheet()
    dragged.sheet.swiping = true
    dragged.resize(480)
    expect(dragged.sheet.animate).not.toHaveBeenCalled()

    duration = '0s'
    const reduced = mountSheet()
    reduced.resize(480)
    expect(reduced.sheet.animate).not.toHaveBeenCalled()

    expect(mountSheet(false).stop).toBeUndefined()
})

test('stops with the sheet', () => {
    const { motions, resize, stop } = mountSheet()
    resize(480)
    stop?.()
    expect(disconnect).toHaveBeenCalledOnce()
    expect(motions[0].cancel).toHaveBeenCalledOnce()
})
