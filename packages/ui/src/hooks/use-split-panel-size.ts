import { useCallback, useEffect, useState, type RefObject } from 'react'

const PRIMARY_MIN_REM = 18
const PRIMARY_MAX_REM = 44
const DETAIL_MIN_REM = 28
const DIVIDER_WIDTH = 1

type SplitPanelSize = {
    paneWidth: number
    minimum: number
    maximum: number
}

type SplitPanelSizeOptions = {
    rootRef: RefObject<HTMLDivElement | null>
    isLandscape: boolean
    preferredRatio: number
}

export function useSplitPanelSize({ rootRef, isLandscape, preferredRatio }: SplitPanelSizeOptions) {
    const [size, setSize] = useState<SplitPanelSize | null>(null)

    useEffect(() => {
        const root = rootRef.current
        if (!root || isLandscape) return

        const observer = new ResizeObserver(([entry]) => {
            const rem = Number.parseFloat(getComputedStyle(root.ownerDocument.documentElement).fontSize)
            const paneWidth = entry.contentRect.width - DIVIDER_WIDTH
            const primaryMinimum = PRIMARY_MIN_REM * rem
            const detailMinimum = DETAIL_MIN_REM * rem

            if (paneWidth < primaryMinimum + detailMinimum) {
                setSize(null)
                return
            }

            setSize({
                paneWidth,
                minimum: primaryMinimum / paneWidth,
                maximum: Math.min(PRIMARY_MAX_REM * rem, paneWidth - detailMinimum) / paneWidth,
            })
        })
        observer.observe(root)

        return () => observer.disconnect()
    }, [isLandscape, rootRef])

    const minimumRatio = size?.minimum ?? 0
    const maximumRatio = size?.maximum ?? 1
    const clampRatio = useCallback((ratio: number): number => (
        Math.min(maximumRatio, Math.max(minimumRatio, ratio))
    ), [maximumRatio, minimumRatio])

    return {
        canSplit: size !== null && !isLandscape,
        clampRatio,
        maximumRatio,
        minimumRatio,
        paneWidth: size?.paneWidth ?? 0,
        primaryRatio: clampRatio(preferredRatio),
    }
}
