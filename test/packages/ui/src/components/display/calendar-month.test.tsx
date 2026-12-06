import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalendarMonth } from '../../../../../../packages/ui/src/components/display/calendar-month'
import type { CalendarEvent } from '../../../../../../packages/ui/src/components/display/calendar-types'
import { OverlayProvider } from '../../../../../../packages/ui/src/components/overlays/overlay-provider'
import { InteractiveSurface } from '../../../../../../packages/ui/src/components/controls/interactive-surface'

const today = new Date(2026, 10, 20, 12)
const events: CalendarEvent[] = [
    { id: 'a', date: new Date(2026, 10, 20, 9), label: 'Sound check', color: 'blue' },
    { id: 'b', date: new Date(2026, 10, 21, 9), label: 'Rehearsal', color: 'green' },
]

function renderMonth(props: Partial<Parameters<typeof CalendarMonth>[0]> = {}): string {
    return renderToStaticMarkup(<OverlayProvider><CalendarMonth date={new Date(2026, 10, 1)} today={today} events={events} {...props} /></OverlayProvider>)
}

function countOf(markup: string, pattern: RegExp): number {
    return markup.match(pattern)?.length ?? 0
}

describe('month calendar keyboard model', () => {
    test('is a grid of rows, column headers and grid cells', () => {
        const markup = renderMonth()

        expect(markup).toContain('role="grid"')
        expect(markup).toContain('aria-label="Month calendar"')
        expect(countOf(markup, /role="columnheader"/g)).toBe(7)
        // Header row plus six weeks: 1 Nov 2026 is a Sunday.
        expect(countOf(markup, /role="row"/g)).toBe(7)
        expect(countOf(markup, /role="gridcell"/g)).toBe(42)
    })

    test('exposes a single day tab stop, on today when it is in the month', () => {
        const markup = renderMonth()
        const dayButtons = markup.match(/<button[^>]*data-calendar-day="[^"]*"[^>]*>/g) ?? []

        expect(dayButtons).toHaveLength(42)
        expect(dayButtons.filter((button) => button.includes('tabindex="0"'))).toHaveLength(1)
        expect(dayButtons.filter((button) => button.includes('tabindex="-1"'))).toHaveLength(41)
        expect(dayButtons.find((button) => button.includes('tabindex="0"'))).toContain('data-calendar-day="2026-10-20"')
    })

    test('puts the tab stop on the first of the month when today is elsewhere', () => {
        const markup = renderMonth({ date: new Date(2026, 11, 1) })
        const tabStop = (markup.match(/<button[^>]*data-calendar-day="[^"]*"[^>]*>/g) ?? []).filter((button) => button.includes('tabindex="0"'))

        expect(tabStop).toHaveLength(1)
        expect(tabStop[0]).toContain('data-calendar-day="2026-11-1"')
    })

    test('takes event links out of the tab order except on the tab-stop day', () => {
        const markup = renderMonth({
            renderEvent: (event) => <InteractiveSurface key={event.id} data-event={event.id}>{event.label}</InteractiveSurface>,
        })
        const eventButtons = markup.match(/<button[^>]*data-event="[^"]*"[^>]*>/g) ?? []

        expect(eventButtons).toHaveLength(2)
        const soundCheck = eventButtons.find((button) => button.includes('data-event="a"'))
        const rehearsal = eventButtons.find((button) => button.includes('data-event="b"'))
        // `a` is on 20 Nov (the tab stop); `b` is on 21 Nov.
        expect(soundCheck).not.toContain('tabindex="-1"')
        expect(rehearsal).toContain('tabindex="-1"')
    })

    test('still names every day with its item count', () => {
        const markup = renderMonth()

        expect(markup).toContain('aria-label="Friday 20 November 2026, 1 item"')
        expect(markup).toContain('aria-label="Monday 16 November 2026, 0 items"')
    })
})
