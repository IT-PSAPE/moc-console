import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useCalendarGridFocus } = await import('../../../../../packages/ui/src/hooks/use-calendar-grid-focus')
const { getCalendarMonthDays } = await import('../../../../../packages/utils/src/calendar-date-range')

type Props = { days: Date[]; fallback: Date; onLeaveGrid?: (date: Date) => void }

const november = getCalendarMonthDays(new Date(2026, 10, 1))
const december = getCalendarMonthDays(new Date(2026, 11, 1))
const focused: string[] = []

function mountGrid(props: Props) {
    const runtime = new HookRuntime(({ days, fallback, onLeaveGrid }: Props) => useCalendarGridFocus(days, fallback, onLeaveGrid))
    runtime.render(props)
    runtime.result!.meta.gridRef.current = {
        querySelector: (selector: string) => ({ focus: () => focused.push(selector) }),
    } as unknown as HTMLDivElement
    return runtime
}

function keyEvent(key: string, day: string | undefined, modifiers: { ctrlKey?: boolean } = {}) {
    return {
        key,
        altKey: false,
        ctrlKey: modifiers.ctrlKey ?? false,
        metaKey: false,
        preventDefault: vi.fn(),
        target: { dataset: day ? { calendarDay: day } : {} },
    } as never
}

beforeEach(() => { focused.length = 0 })

test('exactly one day is the tab stop, starting on the fallback day', () => {
    const runtime = mountGrid({ days: november, fallback: new Date(2026, 10, 22) })
    expect(runtime.result!.state.activeKey).toBe('2026-10-22')
})

test('arrow keys move focus to the neighbouring day and make it the tab stop', () => {
    const props = { days: november, fallback: new Date(2026, 10, 22) }
    const runtime = mountGrid(props)
    const event = keyEvent('ArrowRight', '2026-10-22')

    runtime.result!.actions.handleKeyDown(event)

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(focused).toEqual(['[data-calendar-day="2026-10-23"]'])
    runtime.render(props)
    expect(runtime.result!.state.activeKey).toBe('2026-10-23')
})

test('Home and End go to the Monday and Sunday of the week, Page keys do not leave without a handler', () => {
    const runtime = mountGrid({ days: november, fallback: new Date(2026, 10, 18) })

    runtime.result!.actions.handleKeyDown(keyEvent('Home', '2026-10-18'))
    runtime.result!.actions.handleKeyDown(keyEvent('End', '2026-10-18'))
    runtime.result!.actions.handleKeyDown(keyEvent('PageDown', '2026-10-18'))

    expect(focused).toEqual(['[data-calendar-day="2026-10-16"]', '[data-calendar-day="2026-10-22"]'])
})

test('keys from inside a day (event links) and modified keys are left alone', () => {
    const runtime = mountGrid({ days: november, fallback: new Date(2026, 10, 18) })
    const insideEvent = keyEvent('ArrowDown', undefined)
    const withControl = keyEvent('ArrowDown', '2026-10-18', { ctrlKey: true })
    const unrelatedKey = keyEvent('Enter', '2026-10-18')

    runtime.result!.actions.handleKeyDown(insideEvent)
    runtime.result!.actions.handleKeyDown(withControl)
    runtime.result!.actions.handleKeyDown(unrelatedKey)

    expect(insideEvent.preventDefault).not.toHaveBeenCalled()
    expect(withControl.preventDefault).not.toHaveBeenCalled()
    expect(unrelatedKey.preventDefault).not.toHaveBeenCalled()
    expect(focused).toEqual([])
})

test('a target outside the visible weeks asks for that month and takes focus once it renders', () => {
    const onLeaveGrid = vi.fn()
    const runtime = mountGrid({ days: november, fallback: new Date(2026, 10, 18), onLeaveGrid })

    runtime.result!.actions.handleKeyDown(keyEvent('PageDown', '2026-10-18'))

    expect(onLeaveGrid).toHaveBeenCalledWith(new Date(2026, 11, 18))
    expect(focused).toEqual([])

    runtime.render({ days: december, fallback: new Date(2026, 11, 1), onLeaveGrid })
    expect(focused).toEqual(['[data-calendar-day="2026-11-18"]'])
    expect(runtime.result!.state.activeKey).toBe('2026-11-18')

    runtime.render({ days: december, fallback: new Date(2026, 11, 1), onLeaveGrid })
    expect(focused).toHaveLength(1)
})

test('focus that lands on a day by pointer or Tab becomes the tab stop and cancels a pending move', () => {
    const props = { days: november, fallback: new Date(2026, 10, 18), onLeaveGrid: vi.fn() }
    const runtime = mountGrid(props)

    runtime.result!.actions.handleKeyDown(keyEvent('PageDown', '2026-10-18'))
    runtime.result!.actions.handleFocus({ target: { dataset: { calendarDay: '2026-10-3' } } } as never)
    runtime.render({ ...props, days: december })

    expect(focused).toEqual([])
    runtime.render({ ...props, days: november })
    expect(runtime.result!.state.activeKey).toBe('2026-10-3')
})

test('falls back to the fallback day when the tab stop is no longer in the grid', () => {
    const runtime = mountGrid({ days: november, fallback: new Date(2026, 10, 18) })
    runtime.result!.actions.handleFocus({ target: { dataset: { calendarDay: '2026-10-3' } } } as never)

    runtime.render({ days: december, fallback: new Date(2026, 11, 1) })

    expect(runtime.result!.state.activeKey).toBe('2026-11-1')
})
