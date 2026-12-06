import type { MouseEventHandler } from 'react'
import { PrefetchLink } from '@/components/routing/prefetch-link'
import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { useNavigation } from './app-navigation-context'
import type { NavigationDestination } from './navigation-sections'

type AppNavigationLinkProps = NavigationDestination & {
    onNavigate?: MouseEventHandler<HTMLElement>
}

export function AppNavigationLink({ title, route, icon: Icon, onNavigate }: AppNavigationLinkProps) {
    const { actions } = useNavigation()
    const attention = actions.routeAttention(route)
    return <Sidebar.MenuItem title={title} icon={<Icon />} trailing={<Sidebar.Badge count={attention.count} />} aria-description={attention.description} active={actions.isRouteActive(route)} onClick={onNavigate} render={<PrefetchLink to={`/${route}`} />} />
}
