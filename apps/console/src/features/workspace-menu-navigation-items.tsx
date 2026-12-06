import type { MouseEvent } from 'react'
import { NavigationList } from '@moc/ui/components/navigation/navigation-list'
import { useWorkspaceSwitcher } from './use-workspace-switcher'
import { WorkspaceOptionContent } from './workspace-option-content'

type WorkspaceMenuNavigationItemsProps = {
    onSelect: () => void
}

export function WorkspaceMenuNavigationItems({ onSelect }: WorkspaceMenuNavigationItemsProps) {
    const { actions, meta } = useWorkspaceSwitcher()

    function selectWorkspace(event: MouseEvent<HTMLButtonElement>): void {
        actions.selectWorkspace(event)
        onSelect()
    }

    function renderWorkspace(workspace: (typeof meta.workspaces)[number]) {
        const isCurrent = workspace.id === meta.currentWorkspaceId
        return (
            <NavigationList.Item key={workspace.id} data-workspace-id={workspace.id} aria-label={`${workspace.name}${isCurrent ? ', current workspace' : ''}`} aria-pressed={isCurrent} onClick={selectWorkspace} className="h-auto min-h-control-lg whitespace-normal py-2">
                <WorkspaceOptionContent workspace={workspace} isCurrent={isCurrent} />
            </NavigationList.Item>
        )
    }

    return <NavigationList.Root aria-label="Workspaces">{meta.workspaces.map(renderWorkspace)}</NavigationList.Root>
}
