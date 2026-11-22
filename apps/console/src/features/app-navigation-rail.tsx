import { PrefetchLink } from '@/components/routing/prefetch-link'
import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { Popover } from '@moc/ui/components/overlays/popover'
import { useNavigation } from './app-navigation-context'
import type { navigationSections } from './navigation-sections'
import { WorkspaceSwitcher } from './workspace-switcher'
import { AppNavigationSection } from './app-navigation-section'
import { AppNavigationPreview } from './app-navigation-preview'
import { Search } from './search/search'

export function AppNavigationRail() {
    const { state, actions, meta } = useNavigation()
    const { railRef, sections, previewTriggerId } = meta
    function renderSection(section: (typeof navigationSections)[number]) {
        const Icon = section.icon
        if (section.route) {
            const attention = actions.sectionAttention(section.id)
            return <Sidebar.RailItem key={section.id} title={section.title} icon={<Icon />} badge={<Sidebar.Badge count={attention.count} />} aria-description={attention.description} active={state.activeSection === section.id} tone="brand" onClick={actions.closePreview} nativeButton={false} render={<PrefetchLink to={`/${section.route}`} />} role="link" aria-current={state.activeSection === section.id ? 'page' : undefined} />
        }
        return <AppNavigationSection key={section.id} section={section} />
    }

    return (
        <Sidebar.Rail ref={railRef}>
            <Sidebar.Group className="items-center py-0 pb-3"><Search.RailTrigger /></Sidebar.Group>
            <Popover placement="right-start" open={state.isPreviewOpen} triggerId={previewTriggerId} onOpenChange={actions.changePreview}>
                <Sidebar.Group className="items-center gap-1 py-0">{sections.map(renderSection)}</Sidebar.Group>
                <AppNavigationPreview />
            </Popover>
            <Sidebar.Footer className="mt-auto border-0 px-0 pt-3 pb-0">
                <WorkspaceSwitcher />
            </Sidebar.Footer>
        </Sidebar.Rail>
    )
}
