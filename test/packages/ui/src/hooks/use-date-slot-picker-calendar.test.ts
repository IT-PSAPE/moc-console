import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useDateSlotPickerCalendar } = await import('../../../../../packages/ui/src/components/form/use-date-slot-picker-calendar')
const { useCalendarNavigation } = await import('../../../../../packages/ui/src/hooks/use-calendar-navigation')

test('starts on the selected month and keeps deliberate browsing across equivalent date instances', () => {
    const runtime = new HookRuntime((selected: Date | null) => useDateSlotPickerCalendar(selected, new Date(2026, 10, 1)))
    expect(runtime.render(new Date(2026, 11, 15)).month.getMonth()).toBe(11)
    runtime.result!.changeMonth(new Date(2027, 0, 1))
    expect(runtime.render(new Date(2026, 11, 15)).month.getMonth()).toBe(0)
    runtime.unmount()
})

test('reveals a genuinely changed external selection and retains browsing when cleared', () => {
    const runtime = new HookRuntime((selected: Date | null) => useDateSlotPickerCalendar(selected))
    runtime.render(new Date(2026, 11, 15))
    runtime.result!.changeMonth(new Date(2027, 0, 1))
    runtime.render(new Date(2027, 2, 12))
    expect(runtime.rerender().month.getMonth()).toBe(2)
    runtime.render(null)
    expect(runtime.render(null).month.getMonth()).toBe(2)
    runtime.unmount()
})

test('Today navigation uses the supplied calendar day', () => {
    const today = new Date(2030, 9, 3)
    const runtime = new HookRuntime(() => useCalendarNavigation(today, undefined, undefined, today))
    runtime.render({}).actions.next()
    expect(runtime.rerender().state.date.getMonth()).toBe(10)
    runtime.result!.actions.today()
    expect(runtime.rerender().state.date).toEqual(today)
    runtime.unmount()
})
