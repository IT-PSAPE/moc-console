import { useEffect, useState } from 'react'

/** Fast loads should never flash a spinner: true only after `delay` ms of still waiting. */
export function useDelayedVisibility(delay = 250): boolean {
    const [isVisible, setIsVisible] = useState(false)
    useEffect(() => {
        const timeout = window.setTimeout(() => setIsVisible(true), delay)
        return () => window.clearTimeout(timeout)
    }, [delay])
    return isVisible
}
