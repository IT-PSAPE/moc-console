import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useCivilDateTimeDraft } = await import('../../../../../apps/console/src/hooks/use-civil-date-time-draft')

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
