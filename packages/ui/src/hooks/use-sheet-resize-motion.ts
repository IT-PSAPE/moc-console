import { useCallback, type RefCallback } from 'react'

function isHeightTransition(animation: Animation): boolean {
    return animation instanceof CSSTransition && animation.transitionProperty === 'height'
}

/**
 * A sheet is as tall as its content, so when the content changes while it is
 * open (a list becomes a form) its edge would jump. This moves the edge to the
 * new height with the sheet's own duration and curve.
 */
export function useSheetResizeMotion(enabled: boolean): RefCallback<HTMLElement> {
    return useCallback(function observeSheet(sheet: HTMLElement | null) {
        if (!sheet || !enabled || typeof ResizeObserver === 'undefined') return
        const element = sheet
        let height: number | null = null
        let motion: Animation | null = null

        function followHeight(): void {
            // The observer also reports every frame of the motion it started.
            if (motion?.playState === 'running') return
            const previous = height
            height = element.offsetHeight
            if (previous === null || Math.abs(previous - height) < 2) return
            // A finger, a sheet stacked on top, or content that is itself unfolding is already in charge of the height.
            if (element.hasAttribute('data-swiping') || element.getAnimations({ subtree: true }).some(isHeightTransition)) return
            const { transitionDuration, transitionTimingFunction } = getComputedStyle(element)
            const duration = parseFloat(transitionDuration) * 1000
            if (!duration) return
            const easing = transitionTimingFunction.slice(0, transitionTimingFunction.indexOf(')') + 1) || 'ease'
            motion = element.animate([{ height: `${previous}px`, minHeight: 0 }, { height: `${height}px`, minHeight: 0 }], { duration, easing })
            motion.onfinish = followHeight
        }

        const observer = new ResizeObserver(followHeight)
        observer.observe(element)
        return function stopObserving() {
            observer.disconnect()
            motion?.cancel()
        }
    }, [enabled])
}
