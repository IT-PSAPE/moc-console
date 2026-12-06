import { useWorkspace } from '@/lib/workspace-context'
import type { NavigationAccess } from './navigation-sections'

/** Which management destinations the signed-in member may open. Shared by navigation and search so both show the same set. */
export function useNavigationAccess(canManageScheduledMessages: boolean): NavigationAccess {
    const { role } = useWorkspace()
    return {
        canManageMembers: role?.can_update === true || role?.can_manage_roles === true,
        canManageScheduledMessages,
        canManageTelegram: role?.can_manage_roles === true,
        canManageQuotes: role?.can_manage_roles === true,
    }
}
