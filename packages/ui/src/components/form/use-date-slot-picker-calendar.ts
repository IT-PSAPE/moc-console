import { useState } from 'react'

function calendarDayKey(date: Date | null): string {
    return date ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` : ''
}

/** A new selected day reveals its month; rerenders preserve deliberate browsing. */
export function useDateSlotPickerCalendar(selectedDate: Date | null, defaultMonth?: Date): { month: Date; changeMonth: (date: Date) => void } {
    const selectionKey = calendarDayKey(selectedDate)
    const [navigation, setNavigation] = useState(() => ({ month: selectedDate ?? defaultMonth ?? new Date(), selectionKey }))

    if (selectionKey !== navigation.selectionKey) {
        setNavigation({ month: selectedDate ?? navigation.month, selectionKey })
    }

    function changeMonth(month: Date): void {
        setNavigation({ month, selectionKey })
    }

    return { month: navigation.month, changeMonth }
}
