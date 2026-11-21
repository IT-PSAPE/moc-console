import type { MouseEventHandler } from 'react'
import { Link } from 'react-router-dom'
import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { useNavigation } from './app-navigation-context'
import type { NavigationDestination } from './navigation-sections'

type AppNavigationLinkProps = NavigationDestination & {
    onNavigate?: MouseEventHandler<HTMLElement>
}

export function AppNavigationLink({ title, route, icon: Icon, onNavigate }: AppNavigationLinkProps) {
    const { actions } = useNavigation()
    return <Sidebar.MenuItem title={title} icon={<Icon />} active={actions.isRouteActive(route)} onClick={onNavigate} render={<Link to={`/${route}`} />} />
}
