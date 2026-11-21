import { SidebarSimple as SidebarCollapse } from '@phosphor-icons/react'
import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { useNavigation } from './app-navigation-context'
import { WorkspaceNavigationHeader } from './workspace-navigation-header'
import { AppNavigationMenu } from './app-navigation-menu'

export function AppNavigationContent() {
    const { actions, meta } = useNavigation()
    if (meta.destinations.length === 0) return null

    return (
        <Sidebar.Secondary id="secondary-navigation" aria-label={`${meta.title} navigation`}>
            <WorkspaceNavigationHeader onToggle={actions.toggleCollapsed} toggleLabel="Collapse navigation details" toggleIcon={<SidebarCollapse />} />
            <Sidebar.Content className="pt-0">
                <AppNavigationMenu title={meta.title} destinations={meta.destinations} />
            </Sidebar.Content>
        </Sidebar.Secondary>
    )
}
