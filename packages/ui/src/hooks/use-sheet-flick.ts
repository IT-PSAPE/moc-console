import { useCallback, useEffect, useRef, type RefCallback } from 'react'

const flickSpeed = 0.5 // px per ms, as the finger lifts
const flickMinTravel = 12
const flickWindowMs = 100

type Sample = { y: number; time: number }

/**
 * Closes a bottom sheet on a short flick. Base UI follows the finger and closes
 * after a long drag, but judges a flick by its average speed, so one that starts
 * slowly springs back. This looks at the speed as the finger lifts.
 */
export function useSheetFlick(enabled: boolean, close: () => void): RefCallback<HTMLElement> {
    const closeRef = useRef(close)
    useEffect(() => { closeRef.current = close }, [close])

    return useCallback(function watchSheet(sheet: HTMLElement | null) {
        if (!sheet || !enabled) return
        const element = sheet
        const ownerDocument = sheet.ownerDocument
        let startY: number | null = null
        let samples: Sample[] = []

        function handleTouchStart(): void {
            startY = null
            samples = []
        }

        function handleTouchMove(event: TouchEvent): void {
            // Only while the sheet itself moves, not while its content scrolls.
            if (!element.hasAttribute('data-swiping')) return
            const y = event.touches[0].clientY
            startY ??= y
            samples = [...samples.filter(({ time }) => event.timeStamp - time < flickWindowMs), { y, time: event.timeStamp }]
        }

        function handleTouchEnd(event: TouchEvent): void {
            const first = samples.at(0)
            const last = samples.at(-1)
            if (!first || !last || startY === null || last.y - startY < flickMinTravel) return
            // On the document, so Base UI has decided by now: a sheet it closes is already leaving.
            if (element.hasAttribute('data-ending-style')) return
            const speed = (last.y - first.y) / Math.max(event.timeStamp - first.time, 1)
            if (speed >= flickSpeed) closeRef.current()
        }

        element.addEventListener('touchstart', handleTouchStart, { passive: true })
        element.addEventListener('touchmove', handleTouchMove, { passive: true })
        ownerDocument.addEventListener('touchend', handleTouchEnd, { passive: true })
        return function stopWatching() {
            element.removeEventListener('touchstart', handleTouchStart)
            element.removeEventListener('touchmove', handleTouchMove)
            ownerDocument.removeEventListener('touchend', handleTouchEnd)
        }
    }, [enabled])
}
