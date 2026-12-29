import { cn } from '@moc/utils/cn'
import { createContext, useContext, useLayoutEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from 'react'

// The surface behind the selected item of a group (segment, tab, destination).
// Every selected item renders its own marker, so the resting look is plain CSS
// and never depends on measurement. When the selection moves, the new marker
// starts where the old one was and travels to its place.
//
// Items must not clip (`overflow-hidden`) or form their own stacking context:
// the marker paints behind every label in the group while it moves.

const LastMarkerContext = createContext<RefObject<DOMRect | null> | null>(null)

function SelectionMarkerGroup({ children }: { children: ReactNode }) {
    const lastMarkerRef = useRef<DOMRect | null>(null)
    return <LastMarkerContext.Provider value={lastMarkerRef}>{children}</LastMarkerContext.Provider>
}

/** Reads its time and curve from the marker's own classes, so the tokens and the reduced-motion rule apply. */
function travelFrom(marker: HTMLElement, from: DOMRect): void {
    const { transitionDuration, transitionTimingFunction } = window.getComputedStyle(marker)
    const duration = Number.parseFloat(transitionDuration) * 1000
    const to = marker.getBoundingClientRect()
    if (!duration || !to.width || !from.width || typeof marker.animate !== 'function') return
    marker.animate([
        { translate: `${from.left - to.left}px ${from.top - to.top}px`, width: `${from.width}px`, height: `${from.height}px` },
        { translate: '0px 0px', width: `${to.width}px`, height: `${to.height}px` },
    ], { duration, easing: transitionTimingFunction })
}

function SelectionMarkerIndicator({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
    const lastMarkerRef = useContext(LastMarkerContext)
    const markerRef = useRef<HTMLSpanElement | null>(null)

    useLayoutEffect(() => {
        const marker = markerRef.current
        if (!marker || !lastMarkerRef) return
        if (lastMarkerRef.current) travelFrom(marker, lastMarkerRef.current)
        lastMarkerRef.current = null

        return () => { lastMarkerRef.current = marker.getBoundingClientRect() }
    }, [lastMarkerRef])

    return <span ref={markerRef} aria-hidden="true" className={cn('pointer-events-none absolute inset-0 -z-10 duration-base ease-standard', className)} {...props} />
}

export const SelectionMarker = {
    Group: SelectionMarkerGroup,
    Indicator: SelectionMarkerIndicator,
}
