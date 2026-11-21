import { Sidebar as SidebarExpand } from '@phosphor-icons/react'
import { Popover } from '@moc/ui/components/overlays/popover'
import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { useNavigation } from './app-navigation-context'
import { WorkspaceNavigationHeader } from './workspace-navigation-header'
import { AppNavigationMenu } from './app-navigation-menu'

export function AppNavigationPreview() {
    const { actions, meta } = useNavigation()

    return (
        <Popover.Panel anchor={meta.railRef} sideOffset={4} alignOffset={12} collisionPadding={12} aria-label={`${meta.previewTitle} navigation preview`} className="h-[calc(100dvh-24px)] w-sidebar pb-2">
            <WorkspaceNavigationHeader onToggle={actions.pinPreview} toggleLabel="Pin navigation details" toggleIcon={<SidebarExpand />} />
            <Sidebar.Content className="pt-0">
                <AppNavigationMenu title={meta.previewTitle} destinations={meta.previewDestinations} onNavigate={actions.closePreview} />
            </Sidebar.Content>
        </Popover.Panel>
    )
}
