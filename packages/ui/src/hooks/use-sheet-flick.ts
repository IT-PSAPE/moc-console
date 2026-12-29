import { useCallback, useEffect, useRef, type RefCallback } from 'react'

const flickSpeed = 0.5 // px per ms, as the finger lifts
const flickMinTravel = 12
const flickWindowMs = 64

type Sample = { travel: number; time: number }

/**
 * Closes a bottom sheet on a short flick. Base UI follows the finger and closes
 * after a long drag, but judges a flick by its average speed, so one that starts
 * slowly springs back. This looks at the speed as the finger lifts.
 *
 * It measures how far Base UI has moved the sheet, not the finger, which may be
 * scrolling something sideways. Base UI keeps those moves to itself while it
 * drags, so they are read on the document, before it stops them.
 */
export function useSheetFlick(enabled: boolean, close: () => void): RefCallback<HTMLElement> {
    const closeRef = useRef(close)
    useEffect(() => { closeRef.current = close }, [close])

    return useCallback(function watchSheet(sheet: HTMLElement | null) {
        if (!sheet || !enabled) return
        const element = sheet
        const ownerDocument = sheet.ownerDocument
        let samples: Sample[] = []
        let movedAt = 0

        // Heard before Base UI hears it, so the sheet is still where the previous move put it.
        function recordPreviousMove(): void {
            const travel = parseFloat(element.style.getPropertyValue('--drawer-swipe-movement-y')) || 0
            // A busy phone can merge moves into one longer than the window, so the one before it always counts.
            const recent = samples.filter(({ time }, index) => movedAt - time < flickWindowMs || index === samples.length - 1)
            samples = [...recent, { travel, time: movedAt }]
        }

        function handleTouchStart({ timeStamp }: TouchEvent): void {
            samples = []
            movedAt = timeStamp
        }

        function handleTouchMove({ timeStamp }: TouchEvent): void {
            recordPreviousMove()
            movedAt = timeStamp
        }

        function handleTouchEnd({ timeStamp }: TouchEvent): void {
            const first = samples.at(0)
            const last = samples.at(-1)
            const hasRested = timeStamp - movedAt >= flickWindowMs
            if (!first || !last || hasRested || last.travel < flickMinTravel) return
            // Base UI has decided by now: a sheet it closes is already leaving.
            if (element.hasAttribute('data-ending-style')) return
            if ((last.travel - first.travel) / (movedAt - first.time) >= flickSpeed) closeRef.current()
        }

        ownerDocument.addEventListener('touchstart', handleTouchStart, { passive: true, capture: true })
        ownerDocument.addEventListener('touchmove', handleTouchMove, { passive: true, capture: true })
        ownerDocument.addEventListener('touchend', recordPreviousMove, { passive: true, capture: true })
        ownerDocument.addEventListener('touchend', handleTouchEnd, { passive: true })
        return function stopWatching() {
            ownerDocument.removeEventListener('touchstart', handleTouchStart, { capture: true })
            ownerDocument.removeEventListener('touchmove', handleTouchMove, { capture: true })
            ownerDocument.removeEventListener('touchend', recordPreviousMove, { capture: true })
            ownerDocument.removeEventListener('touchend', handleTouchEnd)
        }
    }, [enabled])
}
