import { Dropdown } from '@moc/ui/components/overlays/dropdown'
import { useWorkspaceSwitcher } from './use-workspace-switcher'
import { WorkspaceOptionContent } from './workspace-option-content'

export function WorkspaceMenuItems() {
    const { actions, meta } = useWorkspaceSwitcher()

    function renderWorkspace(workspace: (typeof meta.workspaces)[number]) {
        return (
            <Dropdown.Item key={workspace.id} data-workspace-id={workspace.id} onClick={actions.selectWorkspace} aria-label={`${workspace.name}${workspace.id === meta.currentWorkspaceId ? ', current workspace' : ''}`} className="landscape:h-auto! landscape:min-h-control-lg landscape:py-2">
                <WorkspaceOptionContent workspace={workspace} isCurrent={workspace.id === meta.currentWorkspaceId} />
            </Dropdown.Item>
        )
    }

    return <>{meta.workspaces.map(renderWorkspace)}</>
}
