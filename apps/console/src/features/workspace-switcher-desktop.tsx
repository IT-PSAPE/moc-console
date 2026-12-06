import { CaretDown, SignOut as LogOut, Gear as Settings, User } from '@moc/ui/icons'
import { Link } from 'react-router-dom'
import { Avatar } from '@moc/ui/components/display/avatar'
import { Label } from '@moc/ui/components/display/text'
import { NavigationList } from '@moc/ui/components/navigation/navigation-list'
import { Dropdown } from '@moc/ui/components/overlays/dropdown'
import { WorkspaceAccountSummary } from './workspace-account-summary'
import { WorkspaceMenuItems } from './workspace-menu-items'
import { useWorkspaceSwitcher } from './use-workspace-switcher'
import { useNavigation } from './app-navigation-context'

export function WorkspaceSwitcherDesktop() {
    const { meta } = useWorkspaceSwitcher()
    const navigation = useNavigation()

    return (
        <Dropdown placement="top-start">
            <Dropdown.Trigger>
                <NavigationList.Item aria-label={`Account menu for ${meta.displayName}. Current workspace: ${meta.workspaceName}`} className="size-control justify-center px-0 landscape:h-control-lg landscape:w-auto landscape:min-w-control-lg landscape:max-w-full landscape:gap-2 landscape:px-1">
                    <Avatar src={meta.avatarUrl} name={meta.initials} size="sm" />
                    <Label.sm className="hidden min-w-0 truncate landscape:block">{meta.workspaceName}</Label.sm>
                    <CaretDown className="hidden size-4 shrink-0 text-tertiary landscape:block" aria-hidden="true" />
                </NavigationList.Item>
            </Dropdown.Trigger>
            <Dropdown.Panel className="w-72 p-1.5">
                <WorkspaceAccountSummary {...meta} />
                <Dropdown.Separator />
                <Dropdown.Link render={<Link to="/account/settings" />}>
                    <Settings className="size-4 shrink-0" aria-hidden="true" />
                    Settings
                </Dropdown.Link>
                <Dropdown.Item onSelect={navigation.actions.editProfile}>
                    <User className="size-4 shrink-0" aria-hidden="true" />
                    Edit profile
                </Dropdown.Item>
                <Dropdown.Separator />
                <WorkspaceMenuItems />
                <Dropdown.Separator />
                <Dropdown.Item onSelect={navigation.actions.signOut} disabled={navigation.meta.isSigningOut}>
                    <LogOut className="size-4 shrink-0 text-error" aria-hidden="true" />
                    <span className="text-error">{navigation.meta.isSigningOut ? 'Logging out…' : 'Log out'}</span>
                </Dropdown.Item>
            </Dropdown.Panel>
        </Dropdown>
    )
}
