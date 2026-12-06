import { useEffect, useState } from 'react'

type ClockPrecision = 'minute' | 'day'

function currentTime(precision: ClockPrecision): Date {
    const now = new Date()
    if (precision === 'day') now.setHours(0, 0, 0, 0)
    else now.setSeconds(0, 0)
    return now
}

/** Updates at local minute/day boundaries, including after a suspended tab resumes. */
export function useCurrentTime(precision: ClockPrecision = 'minute'): Date {
    const [now, setNow] = useState(() => currentTime(precision))
    useEffect(() => {
        let timeout: number
        function updateTime(): void {
            const next = currentTime(precision)
            setNow(current => current.getTime() === next.getTime() ? current : next)
            window.clearTimeout(timeout)
            const boundary = new Date()
            if (precision === 'day') boundary.setHours(24, 0, 0, 0)
            else boundary.setMinutes(boundary.getMinutes() + 1, 0, 0)
            timeout = window.setTimeout(updateTime, Math.max(1, boundary.getTime() - Date.now()))
        }
        updateTime()
        window.addEventListener('focus', updateTime)
        return () => {
            window.clearTimeout(timeout)
            window.removeEventListener('focus', updateTime)
        }
    }, [precision])
    return now
}
