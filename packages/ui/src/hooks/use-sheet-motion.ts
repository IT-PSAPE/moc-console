import { useCallback, type RefCallback } from 'react'
import { useSheetFlick } from './use-sheet-flick'
import { useSheetResizeMotion } from './use-sheet-resize-motion'

type SheetMotionOptions = { followsContent: boolean; isSheet: boolean; onFlick: () => void }

/** Everything a bottom sheet's panel does beyond what Base UI gives it. */
export function useSheetMotion({ followsContent, isSheet, onFlick }: SheetMotionOptions): RefCallback<HTMLElement> {
    const resizeRef = useSheetResizeMotion(followsContent)
    const flickRef = useSheetFlick(isSheet, onFlick)

    return useCallback(function attachSheet(sheet: HTMLElement | null) {
        const stopResize = resizeRef(sheet)
        const stopFlick = flickRef(sheet)
        return function detachSheet() {
            stopResize?.()
            stopFlick?.()
        }
    }, [flickRef, resizeRef])
}
