import { Check } from '@moc/ui/icons'
import { Avatar } from '@moc/ui/components/display/avatar'
import type { useWorkspaceSwitcher } from './use-workspace-switcher'

type WorkspaceOption = ReturnType<typeof useWorkspaceSwitcher>['meta']['workspaces'][number]

type WorkspaceOptionContentProps = {
    isCurrent: boolean
    workspace: WorkspaceOption
}

export function WorkspaceOptionContent({ isCurrent, workspace }: WorkspaceOptionContentProps) {
    return (
        <>
            <Avatar.initials size="xs" name={workspace.initials} className="bg-secondary text-secondary" />
            <span className="min-w-0 flex-1 truncate text-left landscape:whitespace-normal landscape:wrap-anywhere">{workspace.name}</span>
            {isCurrent && <Check className="size-4 text-secondary" aria-hidden="true" />}
        </>
    )
}
