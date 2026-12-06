import * as React from 'react'
import { expect, test, vi } from 'vitest'
import type { ChangeEvent } from 'react'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useDateTimeFields } = await import('../../../../../packages/ui/src/hooks/use-date-time-fields')

function change(value: string): ChangeEvent<HTMLInputElement> {
    return { currentTarget: { value } } as ChangeEvent<HTMLInputElement>
}

test('preserves an incomplete local date through the empty combined-value echo', () => {
    const onChange = vi.fn()
    const runtime = new HookRuntime((value: string) => useDateTimeFields(value, onChange))
    runtime.render('').actions.handleDateChange(change('2026-12-15'))
    expect(onChange).toHaveBeenLastCalledWith('')
    expect(runtime.render('').state).toEqual({ date: '2026-12-15', time: '', isIncomplete: true })
    runtime.result!.actions.handleTimeChange(change('09:00'))
    expect(onChange).toHaveBeenLastCalledWith('2026-12-15T09:00')
    runtime.unmount()
})

test('controlled parts restore incomplete drafts and emit each complete or cleared edit', () => {
    const onChange = vi.fn()
    const onDraftChange = vi.fn()
    const runtime = new HookRuntime((parts: { date: string; time: string }) => useDateTimeFields('', onChange, parts, onDraftChange))
    expect(runtime.render({ date: '2026-12-15', time: '' }).state.isIncomplete).toBe(true)
    runtime.result!.actions.handleTimeChange(change('09:00'))
    expect(onDraftChange).toHaveBeenLastCalledWith({ date: '2026-12-15', time: '09:00' })
    expect(onChange).toHaveBeenLastCalledWith('2026-12-15T09:00')
    runtime.render({ date: '2026-12-15', time: '09:00' }).actions.handleDateChange(change(''))
    expect(onDraftChange).toHaveBeenLastCalledWith({ date: '', time: '09:00' })
    expect(onChange).toHaveBeenLastCalledWith('')
    runtime.unmount()
})

test('a saved date without a time stays valid until its date changes', () => {
    const runtime = new HookRuntime((parts?: { date: string; time: string }) => useDateTimeFields('2026-12-15', undefined, parts))
    expect(runtime.render().state).toEqual({ date: '2026-12-15', time: '', isIncomplete: false })
    expect(runtime.render({ date: '2026-12-16', time: '' }).state.isIncomplete).toBe(true)
    expect(runtime.render({ date: '2026-12-15', time: '' }).state.isIncomplete).toBe(false)
    runtime.unmount()
})
