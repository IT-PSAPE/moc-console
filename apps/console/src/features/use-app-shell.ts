import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPath, useLocation, useNavigationType, type Location } from "react-router-dom"
import { useSignOut } from "@/hooks/use-sign-out"
import { useScrollMemory } from "@/hooks/use-scroll-memory"
import { isRouteLoading, subscribeToRouteLoading } from "@/lib/lazy-route"
import { prefetchRoutesWhenIdle } from "@/lib/route-prefetch"
import { useScheduledMessageAccess } from './scheduled-messages/use-scheduled-message-access'

type NavigationFocusState = { returnTo?: string; returnFocus?: string } | null

export function useAppShell() {
  const canManageScheduledMessages = useScheduledMessageAccess()
  const location: Location<NavigationFocusState> = useLocation()
  const navigationType = useNavigationType()
  const previousLocation = useRef<Location<NavigationFocusState> | null>(null)
  const signOut = useSignOut()
  const routeLoading = useSyncExternalStore(subscribeToRouteLoading, isRouteLoading)
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => {
    const previous = previousLocation.current
    previousLocation.current = location
    if (previous?.pathname === location.pathname) return
    const returnFocus = previous?.state?.returnTo === createPath(location) ? previous.state.returnFocus : undefined
    if (!returnFocus) return

    const frame = requestAnimationFrame(() => {
      const main = document.getElementById('main-content')
      if (!main) return
      const trigger = main.querySelector<HTMLElement>(`[data-detail-trigger="${CSS.escape(returnFocus)}"]`)
      trigger?.focus({ preventScroll: navigationType === 'POP' })
      if (trigger === document.activeElement) return
      main.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [location, navigationType])

  useScrollMemory('main-content')
  useEffect(() => prefetchRoutesWhenIdle(), [])

  function openProfile() {
    setProfileOpen(true)
  }

  return {
    state: { isSigningOut: signOut.state.isSigningOut, profileOpen, isRouteLoading: routeLoading, canManageScheduledMessages },
    actions: { signOut: signOut.actions.signOut, openProfile, setProfileOpen },
  }
}
