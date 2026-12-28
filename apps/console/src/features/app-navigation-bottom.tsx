import { DotsThree, MagnifyingGlass } from '@moc/ui/icons'
import { PrefetchLink } from '@/components/routing/prefetch-link'
import { Button } from '@moc/ui/components/controls/button'
import { BottomNavigation } from '@moc/ui/components/navigation/bottom-navigation'
import { Modal } from '@moc/ui/components/overlays/modal'
import { useNavigation } from './app-navigation-context'
import { AppNavigationMenu } from './app-navigation-menu'
import { mobilePrimaryDestinations, type MobilePrimaryDestination } from './navigation-sections'
import { useMoreNavigation } from './use-more-navigation'
import { useSearch } from './search/search-context'

export function AppNavigationBottom() {
    const { state, actions, meta } = useNavigation()
    const more = useMoreNavigation()
    const search = useSearch()

    function renderPrimary(destination: MobilePrimaryDestination) {
        const { title, route, icon: Icon } = destination
        const active = actions.isMobilePrimaryActive(destination)
        const attention = destination.section ? actions.sectionAttention(destination.section) : actions.routeAttention(route)
        return <BottomNavigation.Item key={route} label={title} icon={<Icon weight={active ? 'fill' : 'regular'} aria-hidden="true" />} hasAttention={attention.count > 0} aria-description={attention.description} active={active} nativeButton={false} role="link" aria-current={active ? 'page' : undefined} render={<PrefetchLink to={`/${route}`} />} />
    }

    function renderGroup(group: (typeof meta.moreGroups)[number]) {
        return <AppNavigationMenu key={group.title} {...group} onNavigate={more.followLink} />
    }

    return (
        <Modal open={more.isOpen} onOpenChange={more.changeOpen}>
            <BottomNavigation.Root aria-label="Main navigation">
                {mobilePrimaryDestinations.map(renderPrimary)}
                <Modal.Trigger>
                    <BottomNavigation.Item label="More" icon={<DotsThree weight="bold" aria-hidden="true" />} active={state.isMoreActive || more.isOpen} aria-current={state.isMoreActive || undefined} />
                </Modal.Trigger>
            </BottomNavigation.Root>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.FullScreenPanel.EdgeToEdge aria-label="More">
                        <Modal.Header className="pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1.25rem,env(safe-area-inset-right))] pl-[max(1.25rem,env(safe-area-inset-left))]">More</Modal.Header>
                        <Modal.Content className="gap-3 sequence [--sequence-start:40ms] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pt-0">
                            <Button variant="secondary" icon={<MagnifyingGlass aria-hidden="true" />} onClick={search.actions.openMenu} className="w-full justify-start">Search everything</Button>
                            {meta.moreGroups.map(renderGroup)}
                        </Modal.Content>
                    </Modal.FullScreenPanel.EdgeToEdge>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
