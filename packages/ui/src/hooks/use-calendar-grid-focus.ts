import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { getCalendarDateKey } from '@moc/utils/calendar-date-range'
import { getCalendarGridTarget } from '@moc/utils/calendar-grid-navigation'

/**
 * Roving focus for a month grid: one day is the tab stop, arrow keys, Home, End,
 * PageUp and PageDown move between days. A target outside the visible weeks is
 * handed to `onLeaveGrid` (which shows that month) and focused once it renders.
 */
export function useCalendarGridFocus(days: Date[], fallbackDate: Date, onLeaveGrid?: (date: Date) => void) {
    const [focusedKey, setFocusedKey] = useState<string | null>(null)
    const gridRef = useRef<HTMLDivElement | null>(null)
    const pendingKey = useRef<string | null>(null)
    const dayKeys = new Set(days.map(getCalendarDateKey))
    const activeKey = focusedKey !== null && dayKeys.has(focusedKey) ? focusedKey : getCalendarDateKey(fallbackDate)

    function focusDay(key: string): void {
        gridRef.current?.querySelector<HTMLElement>(`[data-calendar-day="${key}"]`)?.focus()
    }

    function handleKeyDown(event: KeyboardEvent<HTMLElement>): void {
        const key = (event.target as HTMLElement).dataset.calendarDay
        if (!key || event.altKey || event.ctrlKey || event.metaKey) return
        const current = days.find((day) => getCalendarDateKey(day) === key)
        const target = current ? getCalendarGridTarget(current, event.key) : null
        if (!target) return
        event.preventDefault()
        const targetKey = getCalendarDateKey(target)
        if (dayKeys.has(targetKey)) {
            setFocusedKey(targetKey)
            focusDay(targetKey)
        } else if (onLeaveGrid) {
            pendingKey.current = targetKey
            setFocusedKey(targetKey)
            onLeaveGrid(target)
        }
    }

    function handleFocus(event: FocusEvent<HTMLElement>): void {
        const key = (event.target as HTMLElement).dataset.calendarDay
        if (!key) return
        pendingKey.current = null
        setFocusedKey(key)
    }

    useLayoutEffect(() => {
        const key = pendingKey.current
        if (key === null || !dayKeys.has(key)) return
        pendingKey.current = null
        focusDay(key)
    })

    return { state: { activeKey }, actions: { handleKeyDown, handleFocus }, meta: { gridRef } }
}
