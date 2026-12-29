import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useSheetFlick } = await import('../../../../../packages/ui/src/hooks/use-sheet-flick')

/** How far the finger has pulled the sheet, and when. */
type Step = [travel: number, time: number]
type Options = { enabled?: boolean; leaving?: boolean }

function drag(steps: Step[], liftedAt: number, { enabled = true, leaving = false }: Options = {}) {
    let travel = 0
    const ownerDocument = new EventTarget()
    const sheet = Object.assign(new EventTarget(), {
        ownerDocument,
        style: { getPropertyValue: () => `${travel}px` },
        hasAttribute: (name: string) => leaving && name === 'data-ending-style',
    })
    const close = vi.fn()
    const runtime = new HookRuntime((isEnabled: boolean) => useSheetFlick(isEnabled, close))
    const watch = runtime.render(enabled) as (node: unknown) => (() => void) | undefined
    const stop = watch(sheet)
    // Base UI stops these events at the document, so the sheet itself never hears one.
    // The order of listeners in a real page is covered by `verifySheetTouch` in the browser suite.
    function fire(type: string, timeStamp: number): void {
        const event = new Event(type)
        Object.defineProperty(event, 'timeStamp', { value: timeStamp })
        ownerDocument.dispatchEvent(event)
    }
    function gesture(): void {
        fire('touchstart', 0)
        for (const [next, time] of steps) {
            fire('touchmove', time)
            travel = next
        }
        fire('touchend', liftedAt)
    }
    gesture()
    stop?.()
    gesture()
    return close
}

const slowStartThenFlick: Step[] = [[0, 0], [4, 200], [8, 400], [30, 416], [55, 432], [80, 448], [105, 464]]

test('closes on a flick even when the finger started slowly, once', () => {
    expect(drag(slowStartThenFlick, 470)).toHaveBeenCalledOnce()
})

test('closes on a flick that a busy phone merged into one long move', () => {
    expect(drag([[0, 0], [2, 60], [44, 124]], 130)).toHaveBeenCalledOnce()
})

test.each<[string, Step[], number]>([
    ['the finger rested before lifting', slowStartThenFlick, 900],
    ['the finger paused briefly before lifting', slowStartThenFlick, 550],
    ['the drag was slow', [[0, 0], [10, 100], [20, 200], [30, 300], [32, 316]], 330],
    ['the finger only twitched', [[0, 0], [8, 8], [8, 16]], 18],
    ['the sheet was pulled up', [[0, 0], [-7, 16], [-10, 32]], 34],
    ['the finger moved something else, such as a row that scrolls sideways', [[0, 0], [0, 16], [0, 32], [0, 48]], 50],
])('stays when %s', (_reason, steps, liftedAt) => {
    expect(drag(steps, liftedAt)).not.toHaveBeenCalled()
})

test('leaves a sheet that is already closing, and desktop panels, alone', () => {
    expect(drag(slowStartThenFlick, 470, { leaving: true })).not.toHaveBeenCalled()
    expect(drag(slowStartThenFlick, 470, { enabled: false })).not.toHaveBeenCalled()
})
