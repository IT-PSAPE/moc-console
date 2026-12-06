import { createContext, useContext, type RefObject } from 'react'

// A close guard is the owner's "may I close?" handler (for example the same
// function its Cancel button runs, which may open an unsaved-changes dialog).
export type ModalCloseGuard = () => void

export type ModalContextValue = {
    state: {
        isOpen: boolean
        isTopmost: boolean
        zIndex: number
    }
    actions: {
        // Guarded: runs the registered close guard, or closes outright when none.
        close: () => void
        open: () => void
        setOpen: (nextOpen: boolean) => void
    }
    meta: {
        closeOnBackdropClick: boolean
        closeGuardRef: RefObject<ModalCloseGuard | null>
    }
}

export const ModalContext = createContext<ModalContextValue | null>(null)

export function useModal() {
    const context = useContext(ModalContext)

    if (!context) {
        throw new Error('useModal must be used within a Modal')
    }

    return context
}
