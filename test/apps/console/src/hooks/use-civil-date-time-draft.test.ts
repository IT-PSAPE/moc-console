import * as React from 'react'
import type { ChangeEvent } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useCivilDateTimeDraft } = await import('../../../../../apps/console/src/hooks/use-civil-date-time-draft')
const { useDateTimeFields } = await import('@moc/ui/hooks/use-date-time-fields')

beforeEach(() => {
  const options = new Intl.DateTimeFormat().resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...options, timeZone: 'America/New_York' })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('an invalid draft keeps the entered parts, focuses the field on save, and corrects without normalizing the draft', () => {
  const onChange = vi.fn()
  const focus = vi.fn()
  const getElementById = vi.fn(() => ({ focus }))
  vi.stubGlobal('document', { getElementById })
  const original = '2027-11-07T06:30:45.654321Z'
  const runtime = new HookRuntime((scope: string) => useCivilDateTimeDraft({ scope, value: original, original, dateId: 'date', timeId: 'time', onChange, required: true }))

  runtime.render('request-1').field.onDraftChange({ date: '2027-03-14', time: '02:30' })
  const invalid = runtime.rerender()
  expect(invalid.isInvalid).toBe(true)
  expect(invalid.field.draftValue).toEqual({ date: '2027-03-14', time: '02:30' })
  expect(invalid.validate).toThrow('doesn’t exist')
  expect(getElementById).toHaveBeenCalledWith('time')
  expect(focus).toHaveBeenCalledOnce()
  expect(onChange).not.toHaveBeenCalled()

  invalid.field.onDraftChange({ date: '2027-03-14', time: '03:30' })
  expect(runtime.rerender().isInvalid).toBe(false)
  expect(onChange).toHaveBeenLastCalledWith('2027-03-14T07:30:00.000Z')
  runtime.result!.field.onDraftChange({ date: '2027-11-07', time: '01:30' })
  expect(onChange).toHaveBeenLastCalledWith(original)

  runtime.result!.field.onDraftChange({ date: '2027-03-14', time: '02:30' })
  expect(runtime.render('request-2').field.draftValue).toBeUndefined()
  runtime.unmount()
})

test('an optional timestamp clears only after both editable parts are cleared', () => {
  const onChange = vi.fn()
  const original = '2027-03-14T07:30:45.654321Z'
  const runtime = new HookRuntime(() => useCivilDateTimeDraft({ scope: 'booking-1', value: original, original, dateId: 'date', timeId: 'time', onChange }))

  runtime.render().field.onDraftChange({ date: '', time: '03:30' })
  const partial = runtime.rerender()
  expect(partial.isInvalid).toBe(true)
  expect(partial.field.draftValue).toEqual({ date: '', time: '03:30' })
  expect(onChange).not.toHaveBeenCalled()

  partial.field.onDraftChange({ date: '', time: '' })
  expect(runtime.rerender().isInvalid).toBe(false)
  expect(onChange).toHaveBeenCalledExactlyOnceWith(null)
  runtime.unmount()
})

test.each([
  { part: 'date', action: 'handleDateChange', value: '2026-10-28', expected: '2026-10-27T22:30:00.000Z' },
  { part: 'time', action: 'handleTimeChange', value: '14:15', expected: '2026-10-27T12:15:00.000Z' },
] as const)('editing the request due $part preserves the other local part across a UTC day boundary', ({ action, value, expected }) => {
  const options = new Intl.DateTimeFormat().resolvedOptions()
  vi.mocked(Intl.DateTimeFormat.prototype.resolvedOptions).mockReturnValue({ ...options, timeZone: 'Africa/Johannesburg' })
  const onChange = vi.fn()
  const original = '2026-10-26T22:30:00.000Z'
  const runtime = new HookRuntime(() => {
    const { field } = useCivilDateTimeDraft({ scope: 'request-1', value: original, original, dateId: 'due-date', timeId: 'due-time', onChange, required: true })
    return useDateTimeFields(field.value, undefined, field.draftValue, field.onDraftChange)
  })

  const fields = runtime.render()
  expect(fields.state).toMatchObject({ date: '2026-10-27', time: '00:30' })
  fields.actions[action]({ currentTarget: { value } } as ChangeEvent<HTMLInputElement>)
  expect(onChange).toHaveBeenCalledExactlyOnceWith(expected)
  runtime.unmount()
})
