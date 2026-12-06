import { useEffect } from 'react'
import { useDrawer, type DrawerCloseGuard } from './drawer'

// Routes Drawer dismissal requests through the editor's close decision.
export function useDrawerCloseGuard(guard: DrawerCloseGuard): void {
    const { meta } = useDrawer()
    const { closeGuardRef } = meta

    useEffect(() => {
        closeGuardRef.current = guard

        return function releaseGuard() {
            if (closeGuardRef.current === guard) closeGuardRef.current = null
        }
    }, [closeGuardRef, guard])
}
