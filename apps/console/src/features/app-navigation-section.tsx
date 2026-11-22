import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { Popover } from '@moc/ui/components/overlays/popover'
import { useNavigation } from './app-navigation-context'
import type { navigationSections } from './navigation-sections'

export function AppNavigationSection({ section }: { section: (typeof navigationSections)[number] }) {
    const { state, actions } = useNavigation()
    const Icon = section.icon
    const attention = actions.sectionAttention(section.id)

    if (!state.isCollapsed) return <Sidebar.RailItem title={section.title} icon={<Icon />} badge={<Sidebar.Badge count={attention.count} />} aria-description={attention.description} active={state.activeSection === section.id} tone="brand" data-section={section.id} onClick={actions.selectDesktopSection} aria-pressed={state.activeSection === section.id} aria-controls="secondary-navigation" />

    // Open on entry rather than pointer rest; keep the safe-polygon close grace.
    return (
        <Popover.Trigger id={`navigation-preview-${section.id}`} openOnHover delay={0} closeDelay={350}>
            <Sidebar.RailButton title={section.title} icon={<Icon />} badge={<Sidebar.Badge count={attention.count} />} aria-description={attention.description} active={state.activeSection === section.id} tone="brand" data-section={section.id} onClick={actions.selectDesktopSection} onKeyDown={actions.openPreviewWithKeyboard} aria-pressed={state.activeSection === section.id} />
        </Popover.Trigger>
    )
}
