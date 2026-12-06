import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalendarCell } from '../../../../../../packages/ui/src/components/display/calendar-cell'
import type { CalendarEvent } from '../../../../../../packages/ui/src/components/display/calendar-types'

const now = new Date(2026, 10, 20, 12)

function renderCell(events: CalendarEvent[]): string {
  return renderToStaticMarkup(<CalendarCell date={new Date(2026, 10, 19)} events={events} isCurrentMonth isToday={false} now={now} />)
}

describe('calendar overdue events', () => {
  test('finished past events get the dashed past marker', () => {
    expect(renderCell([{ id: 'done', date: new Date(2026, 10, 19, 9), label: 'Done', color: 'blue' }])).toContain('data-calendar-past="true"')
  })

  test('overdue events in the past keep the solid error tone without the past marker', () => {
    const markup = renderCell([{ id: 'late', date: new Date(2026, 10, 19, 9), label: 'Late', color: 'red', overdue: true }])
    expect(markup).not.toContain('data-calendar-past="true"')
    expect(markup).toContain('bg-error')
  })
})
