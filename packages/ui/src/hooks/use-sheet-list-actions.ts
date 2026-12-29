import { useRef, type RefObject } from 'react'

type ListActions = { unmount: () => void }

type SheetListActions<Actions extends ListActions> = {
    actionsRef: RefObject<Actions | null>
    handleSheetOpenChangeComplete: (isOpen: boolean) => void
}

/**
 * On a phone a menu, select or combobox lives inside a bottom sheet. Base UI
 * removes the list the moment it closes, which would take the sheet away in
 * one frame. This keeps the list until the sheet has finished sliding out.
 */
export function useSheetListActions<Actions extends ListActions = ListActions>(): SheetListActions<Actions> {
    const actionsRef = useRef<Actions | null>(null)

    function handleSheetOpenChangeComplete(isOpen: boolean) {
        if (!isOpen) actionsRef.current?.unmount()
    }

    return { actionsRef, handleSheetOpenChangeComplete }
}
