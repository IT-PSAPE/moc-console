import { useEffect } from 'react'
import { useModal, type ModalCloseGuard } from './modal-context'

// Routes every close request (Escape, backdrop press, swipe, header close,
// `Modal.Close`) through `guard` instead of closing the modal directly. The
// guard must finish by calling the consumer's own `onOpenChange(false)`.
export function useModalCloseGuard(guard: ModalCloseGuard): void {
    const { meta } = useModal()
    const { closeGuardRef } = meta

    useEffect(() => {
        closeGuardRef.current = guard

        return function releaseGuard() {
            if (closeGuardRef.current === guard) closeGuardRef.current = null
        }
    }, [closeGuardRef, guard])
}
