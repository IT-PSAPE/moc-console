import { Outlet } from 'react-router-dom'
import { useRoutePresentation } from '@/hooks/use-route-presentation'

export function RoutePresentationLayout() {
  useRoutePresentation()
  return <Outlet />
}
