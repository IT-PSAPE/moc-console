import { cloneElement, isValidElement, type ReactNode } from 'react'
import { formatCalendarDate, isCalendarEventPast } from '@moc/utils/calendar-presentation'
import { getCalendarDateKey } from '@moc/utils/calendar-date-range'
import { cn } from '@moc/utils/cn'
import { InteractiveSurface } from '../controls/interactive-surface'
import { CalendarEventContent } from './calendar-event'
import type { CalendarEvent, CalendarRenderEvent } from './calendar-types'

const eventDotColorMap: Record<NonNullable<CalendarEvent['color']>, string> = {
    red: 'bg-error_solid',
    orange: 'bg-text-warning',
    yellow: 'bg-utility-yellow-700',
    green: 'bg-text-success',
    blue: 'bg-utility-blue-700',
    purple: 'bg-utility-purple-700',
    gray: 'bg-text-quaternary',
}

const visibleEventCount = 3

export type CalendarCellProps<T = unknown> = {
    date: Date
    events: CalendarEvent<T>[]
    isCurrentMonth: boolean
    isLandscape?: boolean
    isSelected?: boolean
    /** The day that holds the grid's single tab stop. Its events stay reachable by Tab; other days' events do not. */
    isTabStop?: boolean
    isToday: boolean
    now?: Date
    onSelect?: (date: Date) => void
    renderEvent?: CalendarRenderEvent<T>
}

export function CalendarCell<T = unknown>({ date, events, isCurrentMonth, isLandscape = false, isSelected = false, isTabStop = true, isToday, now = new Date(), onSelect, renderEvent }: CalendarCellProps<T>) {
    const dayKey = getCalendarDateKey(date)
    const dayLabel = `${formatCalendarDate(date)}, ${events.length} item${events.length === 1 ? '' : 's'}`
    const tabIndex = isTabStop ? 0 : -1
    const hiddenCount = events.length - visibleEventCount
    const dateClass = cn(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-full paragraph-xs',
        isToday ? 'bg-brand_solid text-on-brand' : isCurrentMonth ? 'text-secondary' : 'text-quaternary',
    )

    function selectDate() {
        onSelect?.(date)
    }

    // A custom event renderer returns its own focusable element; take it out of the tab order unless this day is the tab stop.
    function withTabStop(node: ReactNode): ReactNode {
        if (isTabStop || !isValidElement<{ tabIndex?: number }>(node)) return node
        return cloneElement(node, { tabIndex: -1 })
    }

    function renderItem(event: CalendarEvent<T>, index: number) {
        const isPast = isCalendarEventPast(event, now) && !event.overdue
        const content = renderEvent
            ? withTabStop(renderEvent(event, index))
            : <CalendarEventContent color={event.color} title={event.label}>{event.label}</CalendarEventContent>
        return <div key={event.id ?? index} data-calendar-past={isPast || undefined} className="min-w-0">{content}</div>
    }

    function renderDot(event: CalendarEvent<T>, index: number) {
        const isPast = isCalendarEventPast(event, now) && !event.overdue
        return <span key={event.id ?? index} className={cn('size-1 shrink-0 rounded-full', eventDotColorMap[event.color ?? 'gray'], isPast && 'opacity-50')} />
    }

    if (isLandscape) {
        return (
            <div role="gridcell" className={cn('flex min-w-0 border-r border-b border-secondary', !isCurrentMonth && 'bg-secondary', isSelected && 'bg-brand')}>
                <InteractiveSurface
                    data-calendar-day={dayKey}
                    tabIndex={tabIndex}
                    aria-label={dayLabel}
                    aria-haspopup="dialog"
                    aria-pressed={isSelected}
                    onClick={selectDate}
                    className="flex min-h-20 min-w-0 flex-1 flex-col items-center gap-1 px-0.5 py-2"
                >
                    <span className={dateClass}>{date.getDate()}</span>
                    <span className="flex flex-wrap justify-center gap-0.5" aria-hidden="true">
                        {events.slice(0, visibleEventCount).map(renderDot)}
                        {hiddenCount > 0 && <span className="text-xs text-tertiary">+{hiddenCount}</span>}
                    </span>
                </InteractiveSurface>
            </div>
        )
    }

    return (
        <div role="gridcell" className={cn('flex min-h-28 min-w-0 flex-col gap-1 border-r border-b border-secondary p-2', !isCurrentMonth && 'bg-secondary/60')}>
            <InteractiveSurface
                data-calendar-day={dayKey}
                tabIndex={tabIndex}
                aria-label={dayLabel}
                aria-haspopup="dialog"
                onClick={selectDate}
                className={cn(dateClass, 'self-start hover:ring-2 hover:ring-border-secondary')}
            >
                {date.getDate()}
            </InteractiveSurface>
            <div className="flex min-w-0 flex-col gap-1">{events.slice(0, visibleEventCount).map(renderItem)}</div>
            {hiddenCount > 0 && (
                <InteractiveSurface
                    tabIndex={tabIndex}
                    onClick={selectDate}
                    aria-label={`Show all ${events.length} items on ${formatCalendarDate(date)}`}
                    className="px-1 text-left label-xs text-tertiary hover:text-primary"
                >
                    {hiddenCount} more…
                </InteractiveSurface>
            )}
        </div>
    )
}
