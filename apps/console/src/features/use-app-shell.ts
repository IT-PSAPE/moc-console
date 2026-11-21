import { useEffect, useRef, useState } from "react"
import { createPath, useLocation, type Location } from "react-router-dom"
import { useSidebar } from "@moc/ui/components/navigation/sidebar"
import { useSignOut } from "@/hooks/use-sign-out"
import { useScheduledMessageAccess } from './scheduled-messages/use-scheduled-message-access'

type NavigationFocusState = { focusMain?: boolean; returnTo?: string; returnFocus?: string } | null

export function useAppShell() {
  const canManageScheduledMessages = useScheduledMessageAccess()
  const location: Location<NavigationFocusState> = useLocation()
  const { state: sidebarState, actions: sidebarActions } = useSidebar()
  const { closeLandscape, setLandscapeOpen } = sidebarActions
  const previousLocation = useRef<Location<NavigationFocusState> | null>(null)
  const signOut = useSignOut()
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => {
    closeLandscape()
  }, [closeLandscape, location.pathname])

  useEffect(() => {
    const previous = previousLocation.current
    previousLocation.current = location
    if (previous?.pathname === location.pathname) return
    const returnFocus = previous?.state?.returnTo === createPath(location) ? previous.state.returnFocus : undefined
    if (!returnFocus && !location.state?.focusMain) return

    const frame = requestAnimationFrame(() => {
      const main = document.getElementById('main-content')
      if (!main) return
      if (returnFocus) {
        const trigger = main.querySelector<HTMLElement>(`[data-detail-trigger="${CSS.escape(returnFocus)}"]`)
        trigger?.focus()
        if (trigger === document.activeElement) return
      }
      main.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [location])

  function openProfile() {
    closeLandscape()
    setProfileOpen(true)
  }

  return {
    state: { isSigningOut: signOut.state.isSigningOut, profileOpen, landscapeSidebarOpen: sidebarState.isLandscapeOpen, canManageScheduledMessages },
    actions: { signOut: signOut.actions.signOut, openProfile, setProfileOpen, closeLandscapeSidebar: closeLandscape, setLandscapeSidebarOpen: setLandscapeOpen },
  }
}
