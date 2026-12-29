import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { SkipLink } from '@moc/ui/components/navigation/skip-link'
import { useAppShell } from './use-app-shell'
import { EditProfileModal } from './account/edit-profile-modal'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { AppNavigation } from './app-navigation'
import { LoadingBar } from '@moc/ui/components/feedback/loading-bar'
import { ScrollArea } from '@moc/ui/components/display/scroll-area'
import { TopBar } from './topbar'
import { WorkspaceSwitcher } from './workspace-switcher'
import { Search } from './search/search'
import { WorkspaceRefreshNotice } from '@/components/feedback/workspace-refresh-notice'


export function AppShell({ children }: { children: React.ReactNode }) {
    const { state, actions } = useAppShell()
    const isLandscape = useIsLandscape()
    return (
        <AppNavigation.Root canManageScheduledMessages={state.canManageScheduledMessages} isSigningOut={state.isSigningOut} onEditProfile={actions.openProfile} onSignOut={actions.signOut}>
            <Search.Root>
                <SkipLink />
                <WorkspaceRefreshNotice />
                <div className="flex h-dvh min-h-0 w-full min-w-0 overflow-hidden bg-secondary text-primary landscape:flex-col">
                    {!isLandscape ? (
                        <Sidebar.Panel className="shrink-0">
                            <AppNavigation.Rail />
                        </Sidebar.Panel>
                    ) : null}

                    <Sidebar.Layout className="flex-1 overflow-hidden py-2 pr-2 landscape:py-0 landscape:pr-0">
                        <Sidebar.Layout className="flex-1 overflow-hidden rounded-xl bg-primary landscape:rounded-none">
                            {!isLandscape ? <AppNavigation.Content /> : null}
                            <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                                {isLandscape ? <TopBar><WorkspaceSwitcher /></TopBar> : <TopBar />}
                                <div className="relative">{state.isRouteLoading ? <LoadingBar label="Loading page" /> : null}</div>
                                <ScrollArea id="main-content" tabIndex={-1} className="flex-1 min-h-0 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-border-brand">
                                    <ScrollArea.Viewport data-page-scroller="">
                                        {/* Vertical scrolling only: Base UI sizes content to fit-content, which lets one long line widen the whole page. */}
                                        <ScrollArea.Content className="h-full w-full min-w-0!">
                                            {children}
                                        </ScrollArea.Content>
                                    </ScrollArea.Viewport>
                                </ScrollArea>
                            </main>
                        </Sidebar.Layout>
                    </Sidebar.Layout>
                    {isLandscape ? <AppNavigation.Bottom /> : null}
                </div>

                <EditProfileModal open={state.profileOpen} onOpenChange={actions.setProfileOpen} />
                <Search.Menu />
                <Search.Shortcuts />
            </Search.Root>
        </AppNavigation.Root>
    )
}
