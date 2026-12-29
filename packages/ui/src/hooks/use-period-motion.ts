import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * Slides the parts matching `selector` in from the side a calendar moved
 * towards. The cells themselves stay mounted, so keyboard focus survives a
 * change of month.
 */
export function usePeriodMotion(containerRef: RefObject<HTMLElement | null>, selector: string, period: number): void {
    const previousPeriod = useRef(period)

    useLayoutEffect(() => {
        const direction = Math.sign(period - previousPeriod.current)
        previousPeriod.current = period
        const container = containerRef.current
        if (!direction || !container) return
        const tokens = getComputedStyle(document.documentElement)
        // Tokens read as "220ms" in development and ".22s" once minified; reduced motion makes them zero.
        const token = tokens.getPropertyValue('--transition-duration-base')
        const duration = parseFloat(token) * (token.trim().endsWith('ms') ? 1 : 1000)
        if (!duration) return
        const easing = tokens.getPropertyValue('--ease-enter').trim() || 'ease-out'
        for (const part of container.querySelectorAll(selector)) {
            part.animate([{ opacity: 0.2, translate: `${direction * 1.5}rem` }, { opacity: 1, translate: '0' }], { duration, easing })
        }
    }, [containerRef, period, selector])
}
