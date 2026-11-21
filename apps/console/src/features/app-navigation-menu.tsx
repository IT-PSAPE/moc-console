import type { MouseEventHandler } from 'react'
import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { AppNavigationLink } from './app-navigation-link'
import type { NavigationDestination } from './navigation-sections'

type AppNavigationMenuProps = {
    title: string
    destinations: NavigationDestination[]
    onNavigate?: MouseEventHandler<HTMLElement>
}

export function AppNavigationMenu({ title, destinations, onNavigate }: AppNavigationMenuProps) {
    function renderDestination(destination: NavigationDestination) {
        return <AppNavigationLink key={destination.route} {...destination} onNavigate={onNavigate} />
    }

    return (
        <Sidebar.Group className="pt-0" role="group" aria-label={title}>
            <Sidebar.GroupTitle title={title} />
            <Sidebar.GroupContent>{destinations.map(renderDestination)}</Sidebar.GroupContent>
        </Sidebar.Group>
    )
}
