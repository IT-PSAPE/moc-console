import { useEffect } from 'react'

export function useScheduledDestinationFocus(destinationId: string, hasDestinationError: boolean): void {
    useEffect(() => {
        if (!hasDestinationError) return
        const frame = requestAnimationFrame(() => document.getElementById(destinationId)?.focus())
        return () => cancelAnimationFrame(frame)
    }, [destinationId, hasDestinationError])
}
