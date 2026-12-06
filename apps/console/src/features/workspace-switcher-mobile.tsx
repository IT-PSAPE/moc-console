import { CaretDown, SignOut as LogOut, Gear as Settings, User } from '@moc/ui/icons'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Avatar } from '@moc/ui/components/display/avatar'
import { Button } from '@moc/ui/components/controls/button'
import { Divider } from '@moc/ui/components/display/divider'
import { Label } from '@moc/ui/components/display/text'
import { NavigationList } from '@moc/ui/components/navigation/navigation-list'
import { Modal } from '@moc/ui/components/overlays/modal'
import { WorkspaceAccountSummary } from './workspace-account-summary'
import { WorkspaceMenuNavigationItems } from './workspace-menu-navigation-items'
import { useWorkspaceSwitcher } from './use-workspace-switcher'
import { useNavigation } from './app-navigation-context'

export function WorkspaceSwitcherMobile() {
    const [isOpen, setIsOpen] = useState(false)
    const { meta } = useWorkspaceSwitcher()
    const navigation = useNavigation()

    function closeMenu(): void {
        setIsOpen(false)
    }

    return (
        <Modal open={isOpen} onOpenChange={setIsOpen}>
            <Modal.Trigger>
                <NavigationList.Item aria-label={`Account menu for ${meta.displayName}. Current workspace: ${meta.workspaceName}`} className="size-control justify-center px-0 landscape:h-control-lg landscape:w-auto landscape:min-w-control-lg landscape:max-w-full landscape:gap-2 landscape:px-1">
                    <Avatar src={meta.avatarUrl} name={meta.initials} size="sm" />
                    <Label.sm className="hidden min-w-0 truncate landscape:block">{meta.workspaceName}</Label.sm>
                    <CaretDown className="hidden size-4 shrink-0 text-tertiary landscape:block" aria-hidden="true" />
                </NavigationList.Item>
            </Modal.Trigger>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.FullScreenPanel.EdgeToEdge aria-label="Workspace and account" className="max-w-none">
                        <Modal.Header className="pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1.25rem,env(safe-area-inset-right))] pl-[max(1.25rem,env(safe-area-inset-left))]">Workspace and account</Modal.Header>
                        <Modal.Content className="gap-4 pr-[max(1.25rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))]">
                            <WorkspaceAccountSummary {...meta} />
                            <Divider />
                            <NavigationList.Root aria-label="Account actions">
                                <Button.Link variant="ghost" icon={<Settings aria-hidden="true" />} render={<Link to="/account/settings" onClick={closeMenu} />} className="w-full justify-start">Settings</Button.Link>
                                <Button variant="ghost" icon={<User aria-hidden="true" />} onClick={navigation.actions.editProfile} className="w-full justify-start">Edit profile</Button>
                            </NavigationList.Root>
                            <Divider />
                            <section aria-label="Workspace options" className="flex w-full flex-col gap-2">
                                <Label.xs className="text-tertiary">Workspaces</Label.xs>
                                <WorkspaceMenuNavigationItems onSelect={closeMenu} />
                            </section>
                            <Divider />
                            <NavigationList.Root aria-label="Sign out">
                                <Button variant="ghost" icon={<LogOut className="text-error" aria-hidden="true" />} onClick={navigation.actions.signOut} disabled={navigation.meta.isSigningOut} className="w-full justify-start">
                                    <span className="text-error">{navigation.meta.isSigningOut ? 'Logging out…' : 'Log out'}</span>
                                </Button>
                            </NavigationList.Root>
                        </Modal.Content>
                    </Modal.FullScreenPanel.EdgeToEdge>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
