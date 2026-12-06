import { DotsThree } from '@moc/ui/icons'
import { PrefetchLink } from '@/components/routing/prefetch-link'
import { Label } from '@moc/ui/components/display/text'
import { BottomNavigation } from '@moc/ui/components/navigation/bottom-navigation'
import { Modal } from '@moc/ui/components/overlays/modal'
import { useNavigation } from './app-navigation-context'
import { AppNavigationMenu } from './app-navigation-menu'
import { mobilePrimaryDestinations, type MobilePrimaryDestination } from './navigation-sections'
import { useMoreNavigation } from './use-more-navigation'

export function AppNavigationBottom() {
    const { state, actions, meta } = useNavigation()
    const more = useMoreNavigation()

    function renderPrimary(destination: MobilePrimaryDestination) {
        const { title, route, icon: Icon } = destination
        const active = actions.isMobilePrimaryActive(destination)
        const attention = destination.section ? actions.sectionAttention(destination.section) : actions.routeAttention(route)
        return <BottomNavigation.Item key={route} label={title} icon={<Icon weight={active ? 'fill' : 'regular'} aria-hidden="true" />} badge={<BottomNavigation.Badge count={attention.count} />} aria-description={attention.description} active={active} nativeButton={false} role="link" aria-current={active ? 'page' : undefined} render={<PrefetchLink to={`/${route}`} />} />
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
                    <Modal.Panel aria-label="More" aria-labelledby="more-navigation-title">
                        <Modal.Header className="py-1">
                            <Label.md id="more-navigation-title">More</Label.md>
                        </Modal.Header>
                        <Modal.Content className="gap-0 px-1 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
                            {meta.moreGroups.map(renderGroup)}
                        </Modal.Content>
                    </Modal.Panel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
