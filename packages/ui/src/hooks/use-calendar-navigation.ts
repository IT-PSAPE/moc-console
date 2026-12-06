import { useState } from 'react'
import { getCalendarPeriodLabel } from '@moc/utils/calendar-presentation'

export function useCalendarNavigation(defaultMonth: Date | undefined, onMonthChange?: (date: Date) => void, month?: Date, todayDate?: Date) {
    const [internalDate, setDate] = useState(() => defaultMonth ?? new Date())
    const date = month ?? internalDate
    function navigate(offset: number) {
        const next = new Date(date.getFullYear(), date.getMonth() + offset, 1)
        setDate(next)
        onMonthChange?.(next)
    }
    function previous() { navigate(-1) }
    function next() { navigate(1) }
    function today() {
        const nextDate = todayDate ?? new Date()
        setDate(nextDate)
        onMonthChange?.(nextDate)
    }
    function selectDate(nextDate: Date) {
        if (date.getMonth() === nextDate.getMonth() && date.getFullYear() === nextDate.getFullYear()) return
        setDate(nextDate)
        onMonthChange?.(nextDate)
    }
    return { state: { date, periodLabel: getCalendarPeriodLabel(date, 'month') }, actions: { previous, next, today, selectDate } }
}
