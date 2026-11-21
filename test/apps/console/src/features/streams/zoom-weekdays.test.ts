import { expect, test } from 'vitest'
import { joinZoomWeekdays, parseZoomWeekdays, zoomWeekdayOfStart } from '../../../../../../apps/console/src/features/streams/zoom-weekdays'

test('weekdays round-trip through Zoom comma syntax, dropping duplicates and invalid days', () => {
  expect(parseZoomWeekdays('2, 4,9,x')).toEqual(['2', '4'])
  expect(parseZoomWeekdays('')).toEqual([])
  expect(joinZoomWeekdays(['7', '1', '1', '0', '3'])).toBe('1,3,7')
  expect(joinZoomWeekdays([])).toBe('')
})

test('the start weekday uses 1 for Sunday and tolerates incomplete input', () => {
  expect(zoomWeekdayOfStart('2099-01-01T12:00')).toBe('5')
  expect(zoomWeekdayOfStart('2026-11-22T09:00')).toBe('1')
  expect(zoomWeekdayOfStart('2026-11-21')).toBe('7')
  expect(zoomWeekdayOfStart('')).toBe('')
})
