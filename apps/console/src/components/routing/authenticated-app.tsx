import { Outlet, matchPath, useLocation, useMatches } from 'react-router-dom'
import { Suspense } from 'react'
import { Page } from '@moc/ui/components/layout/page'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { Lock } from '@moc/ui/icons'
import { ErrorBoundary } from '@/components/feedback/error-boundary'
import { ConsoleBootScreen } from '@/components/feedback/console-boot-screen'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'
import { AppShell } from '@/features/app-shell'
import { RequestsProvider } from '@/features/requests/request-provider'
import { EquipmentProvider } from '@/features/equipment/equipment-provider'
import { StreamsProvider } from '@/features/streams/streams-provider'
import { ChecklistsProvider } from '@/features/checklists/checklists-provider'
import { VenueBookingsProvider } from '@/features/venues/venue-bookings-provider'
import { BreadcrumbProvider } from '@moc/ui/components/navigation/breadcrumb'
import { SidebarProvider } from '@moc/ui/components/navigation/sidebar'
import { TopBarProvider } from '@/features/topbar'
import { UserPreferencesProvider } from '@/features/preferences/user-preferences-provider'
import { WorkspaceProvider, useWorkspace } from '@/lib/workspace-context'
import { useAuth } from '@/lib/auth-context'
import { useSignOut } from '@/hooks/use-sign-out'
import { AuthLayout } from '@/screens/auth/auth-layout'
import { WorkspaceAccessRequired } from '@/screens/auth/workspace-access-required'
import { routes, workspaceLinkParam } from '@/screens/console-routes'

const workspaceLinkRoutes = [routes.requestsDetail, routes.equipmentDetail, routes.bookingDetail, routes.checklistDetail, routes.venueBookingDetail]

export function AuthenticatedApp() {
    const { session } = useAuth()
    const { pathname, search } = useLocation()

    if (!session) return null

    const hasWorkspaceLink = !matchPath(routes.checklistTemplates, pathname) && workspaceLinkRoutes.some((path) => matchPath(path, pathname))
    const linkedWorkspaceId = hasWorkspaceLink
        ? new URLSearchParams(search).get(workspaceLinkParam)
        : null
    return (
        <UserPreferencesProvider key={`${session.user.id}:${session.id}`}><WorkspaceProvider linkedWorkspaceId={linkedWorkspaceId}>
            <WorkspaceAccessGate />
        </WorkspaceProvider></UserPreferencesProvider>
    )
}

function WorkspaceAccessGate() {
    const { currentWorkspaceId, readAccessRevision, linkedWorkspaceStatus, loading, error, refresh } = useWorkspace()
    const signOut = useSignOut()

    function retryWorkspaceAccess(): void {
        void refresh()
    }

    if (loading || linkedWorkspaceStatus === 'switching') {
        return <ConsoleBootScreen />
    }

    if (error) {
        return <AuthLayout><ResourceLoadError error={error} title="Couldn't load workspace access" onRetry={retryWorkspaceAccess} /></AuthLayout>
    }

    if (!currentWorkspaceId) {
        return <WorkspaceAccessRequired onSignOut={signOut.actions.signOut} isSigningOut={signOut.state.isSigningOut} />
    }

    return (
        <>
            <RequestsProvider key={readAccessRevision}>
                <EquipmentProvider>
                    <StreamsProvider>
                        <ChecklistsProvider>
                            <VenueBookingsProvider>
                                <BreadcrumbProvider>
                                    <SidebarProvider>
                                        <TopBarProvider>
                                            <AppShell>
                                                {/* Outside the boundary that resets per page, so the current screen stays until the next is ready. */}
                                                <Suspense fallback={<Page.Loading />}>
                                                    <RouteErrorBoundary>
                                                        {linkedWorkspaceStatus === 'unavailable' ? (
                                                            <Page.Message>
                                                                <EmptyState headingLevel="h1" icon={<Lock />} title="Workspace unavailable" description="This link requires access to the workspace where the record was shared." />
                                                            </Page.Message>
                                                        ) : <Outlet />}
                                                    </RouteErrorBoundary>
                                                </Suspense>
                                            </AppShell>
                                        </TopBarProvider>
                                    </SidebarProvider>
                                </BreadcrumbProvider>
                            </VenueBookingsProvider>
                        </ChecklistsProvider>
                    </StreamsProvider>
                </EquipmentProvider>
            </RequestsProvider>
        </>
    )
}

// Each page starts fresh, but a page with a panel at its own address (a new message
// over the message list) stays mounted, so the panel can slide in and out over it.
function RouteErrorBoundary({ children }: { children: React.ReactNode }) {
    const { pathname } = useLocation()
    const page = useMatches().find((match) => match.pathname !== '/')
    return <ErrorBoundary key={page?.pathname ?? pathname} resetKey={pathname}>{children}</ErrorBoundary>
}
