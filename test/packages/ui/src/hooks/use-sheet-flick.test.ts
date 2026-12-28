import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useSheetFlick } = await import('../../../../../packages/ui/src/hooks/use-sheet-flick')

type Step = [y: number, time: number]

function drag(steps: Step[], liftedAt: number, attributes = ['data-swiping'], enabled = true) {
    const ownerDocument = new EventTarget()
    const sheet = Object.assign(new EventTarget(), { ownerDocument, hasAttribute: (name: string) => attributes.includes(name) })
    const close = vi.fn()
    const runtime = new HookRuntime((isEnabled: boolean) => useSheetFlick(isEnabled, close))
    const watch = runtime.render(enabled) as (node: unknown) => (() => void) | undefined
    const stop = watch(sheet)
    const fire = (target: EventTarget, type: string, timeStamp: number, y = 0) => {
        const event = new Event(type)
        Object.defineProperties(event, { timeStamp: { value: timeStamp }, touches: { value: [{ clientY: y }] } })
        target.dispatchEvent(event)
    }
    fire(sheet, 'touchstart', 0)
    for (const [y, time] of steps) fire(sheet, 'touchmove', time, y)
    fire(ownerDocument, 'touchend', liftedAt)
    stop?.()
    fire(ownerDocument, 'touchend', liftedAt)
    return close
}

const slowStartThenFlick: Step[] = [[100, 0], [104, 200], [108, 400], [130, 416], [155, 432], [180, 448]]

test('closes on a flick even when the finger started slowly, once', () => {
    expect(drag(slowStartThenFlick, 450)).toHaveBeenCalledOnce()
})

test.each([
    ['the finger rested before lifting', slowStartThenFlick, 900],
    ['the drag was slow', [[100, 0], [110, 100], [120, 200], [130, 300]], 316],
    ['the finger only twitched', [[100, 0], [108, 8]], 10],
    ['the flick went up', [[200, 0], [150, 16], [100, 32]], 34],
] as [string, Step[], number][])('stays when %s', (_reason, steps, liftedAt) => {
    expect(drag(steps, liftedAt)).not.toHaveBeenCalled()
})

test('leaves scrolling content, a sheet already closing, and desktop panels alone', () => {
    expect(drag(slowStartThenFlick, 450, [])).not.toHaveBeenCalled()
    expect(drag(slowStartThenFlick, 450, ['data-swiping', 'data-ending-style'])).not.toHaveBeenCalled()
    expect(drag(slowStartThenFlick, 450, ['data-swiping'], false)).not.toHaveBeenCalled()
})
