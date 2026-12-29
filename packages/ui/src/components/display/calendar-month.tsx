import { formatCalendarDate, prioritizeCalendarEvents } from '@moc/utils/calendar-presentation'
import { getCalendarDateKey, getCalendarDayEvents } from '@moc/utils/calendar-date-range'
import { cn } from '@moc/utils/cn'
import { useCalendarGridFocus } from '../../hooks/use-calendar-grid-focus'
import { useCalendarMonth } from '../../hooks/use-calendar-month'
import { useIsLandscape } from '../../hooks/use-is-landscape'
import { usePeriodMotion } from '../../hooks/use-period-motion'
import { Drawer } from '../overlays/drawer'
import { Button } from '../controls/button'
import { X as Xmark } from '../../icons'
import { CalendarCell } from './calendar-cell'
import { CalendarEventContent } from './calendar-event'
import type { CalendarEvent, CalendarRenderDayProps, CalendarRenderEvent } from './calendar-types'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export type CalendarMonthProps<T = unknown> = { date: Date; today?: Date; events?: CalendarEvent<T>[]; renderDay?: (props: CalendarRenderDayProps<T>) => React.ReactNode; renderEvent?: CalendarRenderEvent<T>; renderPreviewEvent?: CalendarRenderEvent<T>; onDateSelect?: (date: Date) => void; className?: string }

export function CalendarMonth<T = unknown>({ date, today, events = [], renderDay, renderEvent, renderPreviewEvent, onDateSelect, className }: CalendarMonthProps<T>) {
    const { state, actions } = useCalendarMonth(date, events, onDateSelect)
    const isLandscape = useIsLandscape()
    const currentDay = today ?? state.now
    const todayKey = getCalendarDateKey(currentDay)
    const isTodayVisible = currentDay.getMonth() === date.getMonth() && currentDay.getFullYear() === date.getFullYear()
    const { state: gridState, actions: gridActions, meta: { gridRef } } = useCalendarGridFocus(state.days, isTodayVisible ? currentDay : new Date(date.getFullYear(), date.getMonth(), 1), onDateSelect)
    usePeriodMotion(gridRef, '[data-calendar-month-days]', date.getFullYear() * 12 + date.getMonth())
    const weeks = Array.from({ length: state.days.length / 7 }, (_, week) => state.days.slice(week * 7, week * 7 + 7))
    function renderWeekday(day: string) {
        return <div key={day} role="columnheader" className="flex min-h-8 min-w-0 items-center justify-center border-r border-b border-secondary px-2 py-1 label-xs text-tertiary">{day}</div>
    }
    function renderDate(day: Date) {
        const key = getCalendarDateKey(day)
        const dayEvents = prioritizeCalendarEvents(getCalendarDayEvents(events, day), state.now)
        const isCurrentMonth = day.getMonth() === date.getMonth()
        const isToday = key === todayKey
        if (renderDay) return <div key={key} role="gridcell" className="min-w-0 border-r border-b border-secondary">{renderDay({ date: day, isCurrentMonth, isToday, events: dayEvents })}</div>
        const isSelected = state.previewOpen && state.selectedDate !== null && key === getCalendarDateKey(state.selectedDate)
        return <CalendarCell key={key} date={day} events={dayEvents} now={state.now} isCurrentMonth={isCurrentMonth} isToday={isToday} isLandscape={isLandscape} isSelected={isSelected} isTabStop={key === gridState.activeKey} onSelect={actions.selectDate} renderEvent={renderEvent} />
    }
    function renderWeek(week: Date[]) {
        return <div key={getCalendarDateKey(week[0])} role="row" className="grid grid-cols-7">{week.map(renderDate)}</div>
    }
    function renderPreviewItem(event: CalendarEvent<T>, index: number) {
        const render = renderPreviewEvent ?? renderEvent
        return <div key={event.id ?? index} className="min-w-0">{render ? render(event, index) : <CalendarEventContent color={event.color}>{event.label}</CalendarEventContent>}</div>
    }
    const selectedLabel = state.selectedDate ? formatCalendarDate(state.selectedDate) : ''
    return <>
        <div ref={gridRef} role="grid" aria-label="Month calendar" onKeyDown={gridActions.handleKeyDown} onFocus={gridActions.handleFocus} className={cn('min-w-0 overflow-x-hidden overflow-y-auto [&>div]:-mr-px [&>div:last-child]:-mb-px', className)}>
            <div role="row" className="sticky top-0 z-10 grid shrink-0 grid-cols-7 bg-primary">{weekdays.map(renderWeekday)}</div>
            <div role="rowgroup" data-calendar-month-days="" className="grid auto-rows-[minmax(min-content,1fr)]">{weeks.map(renderWeek)}</div>
        </div>
        {!renderDay && <Drawer open={state.previewOpen} onOpenChange={actions.setPreviewOpen} mobileSide="bottom"><Drawer.Portal><Drawer.Backdrop /><Drawer.Panel aria-label={`Items on ${selectedLabel}`}><Drawer.Header><h2 className="min-w-0 flex-1 label-md">{selectedLabel}</h2><Drawer.Close><Button.Icon variant="ghost" aria-label="Close day preview" icon={<Xmark />} /></Drawer.Close></Drawer.Header><Drawer.Content className="gap-1 p-3">{state.selectedEvents.length ? state.selectedEvents.map(renderPreviewItem) : <p className="paragraph-sm text-tertiary">No items scheduled for this day.</p>}</Drawer.Content></Drawer.Panel></Drawer.Portal></Drawer>}
    </>
}
