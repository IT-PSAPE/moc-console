import { lazy, Suspense } from 'react'
import { createBrowserRouter, Link, matchPath, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import { routes, workspaceLinkParam } from './screens/console-routes'
import { routeModules } from './lib/route-modules'
import { Page } from '@moc/ui/components/layout/page'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { Button } from '@moc/ui/components/controls/button'
import { Lock, Question as HelpCircle } from '@moc/ui/icons'
import { ErrorBoundary } from '@/components/feedback/error-boundary'
import { useAuth } from './lib/auth-context'
import { AppShell } from './features/app-shell'
import { RequestsProvider } from '@/features/requests/request-provider'
import { EquipmentProvider } from '@/features/equipment/equipment-provider'
import { StreamsProvider } from '@/features/streams/streams-provider'
import { ChecklistsProvider } from '@/features/checklists/checklists-provider'
import { VenueBookingsProvider } from '@/features/venues/venue-bookings-provider'
import { BreadcrumbProvider } from '@moc/ui/components/navigation/breadcrumb'
import { SidebarProvider } from '@moc/ui/components/navigation/sidebar'
import { TopBarProvider } from './features/topbar'
import { WorkspaceProvider } from './lib/workspace-context'
import { useWorkspace } from './lib/workspace-context'
import { AuthLayout } from './screens/auth/auth-layout'
import { BootScreen } from './components/feedback/boot-screen'
import { AuthSessionGate } from './screens/auth/auth-session-gate'
import { ResourceLoadError } from './components/feedback/resource-load-error'
import { WorkspaceAccessRequired } from './screens/auth/workspace-access-required'
import { UserPreferencesProvider } from './features/preferences/user-preferences-provider'
import { WorkspacePermissionRoute } from './components/routing/workspace-permission-route'
import { RoutePresentationLayout } from './components/routing/route-presentation-layout'
import { useSignOut } from './hooks/use-sign-out'
import { loginHref, readAuthReturnPath } from './lib/auth-return'

const StreamsScreen = lazy(routeModules.streamsScreen)
const BroadcastsScreen = lazy(routeModules.broadcastsScreen)
const StreamDetailScreen = lazy(routeModules.streamDetailScreen)
const MeetingDetailScreen = lazy(routeModules.meetingDetailScreen)
const BookingsScreen = lazy(routeModules.bookingsScreen)
const BookingDetailScreen = lazy(routeModules.bookingDetailScreen)
const VenueBookingsScreen = lazy(routeModules.venueBookingsScreen)
const VenueBookingDetailScreen = lazy(routeModules.venueBookingDetailScreen)
const EquipmentScreen = lazy(routeModules.equipmentScreen)
const EquipmentDetailScreen = lazy(routeModules.equipmentDetailScreen)
const RequestsScreen = lazy(routeModules.requestsScreen)
const MembersScreen = lazy(routeModules.membersScreen)
const OverviewPage = lazy(routeModules.overviewPage)
const DailyQuotesScreen = lazy(routeModules.dailyQuotesScreen)
const TelegramPage = lazy(routeModules.telegramPage)
const VenueCatalogPage = lazy(routeModules.venueCatalogPage)
const SchedulePage = lazy(routeModules.schedulePage)
const RequestDetailScreen = lazy(routeModules.requestDetailScreen)
const ChecklistsScreen = lazy(routeModules.checklistsScreen)
const ChecklistTemplatesScreen = lazy(routeModules.checklistTemplatesScreen)
const ChecklistDetailScreen = lazy(routeModules.checklistDetailScreen)
const LoginScreen = lazy(routeModules.loginScreen)
const PrivacyPolicyScreen = lazy(routeModules.privacyPolicyScreen)
const TermsOfUseScreen = lazy(routeModules.termsOfUseScreen)
const SupportScreen = lazy(routeModules.supportScreen)
const ZoomDocsScreen = lazy(routeModules.zoomDocsScreen)
const ZoomReviewTestPlanScreen = lazy(routeModules.zoomReviewTestPlanScreen)
const SettingsScreen = lazy(routeModules.settingsScreen)
const MessageTemplateDetailScreen = lazy(routeModules.messageTemplateDetailScreen)
const ScheduledMessagesLayout = lazy(routeModules.scheduledMessagesLayout)
const ScheduledMessagesScreen = lazy(routeModules.scheduledMessagesScreen)
const ScheduledMessageComposeScreen = lazy(routeModules.scheduledMessageComposeScreen)

const workspaceLinkRoutes = [routes.requestsDetail, routes.equipmentDetail, routes.bookingDetail, routes.checklistDetail, routes.venueBookingDetail]

function SuspenseRoute({ children }: { children: React.ReactNode }) {
    return <Suspense fallback={<BootScreen />}>{children}</Suspense>
}

function RequireAuth() {
    const { session } = useAuth()
    const { pathname, search, hash } = useLocation()

    if (!session) {
        return <Navigate to={loginHref(`${pathname}${search}${hash}`, window.location.origin)} replace />
    }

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
        return <BootScreen />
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
                                                <RouteErrorBoundary>
                                                    <Suspense fallback={<Page.Loading />}>
                                                        {linkedWorkspaceStatus === 'unavailable' ? (
                                                            <Page><Page.Content width="standard" className="py-16">
                                                                <EmptyState headingLevel="h1" icon={<Lock />} title="Workspace unavailable" description="This link requires access to the workspace where the record was shared." />
                                                            </Page.Content></Page>
                                                        ) : <Outlet />}
                                                    </Suspense>
                                                </RouteErrorBoundary>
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

function RouteErrorBoundary({ children }: { children: React.ReactNode }) {
    const location = useLocation()
    return <ErrorBoundary key={location.pathname}>{children}</ErrorBoundary>
}

function RedirectIfAuth({ children }: { children: React.ReactNode }) {
    const { session } = useAuth()
    const { search } = useLocation()

    if (session) {
        return <Navigate to={readAuthReturnPath(search, window.location.origin)} replace />
    }

    return children
}

function MembersRoute() {
    const { role } = useWorkspace()
    if (role?.can_update !== true && role?.can_manage_roles !== true) return <Navigate to={`/${routes.overview}`} replace />
    return <MembersScreen />
}

function LegacyScheduleRoute() {
    const { search, hash } = useLocation()
    return <Navigate to={`/${routes.work}${search}${hash}`} replace />
}

const router = createBrowserRouter([{ element: <RoutePresentationLayout />, children: [
    // Auth routes
    { path: routes.login, element: <AuthSessionGate><RedirectIfAuth><SuspenseRoute><LoginScreen /></SuspenseRoute></RedirectIfAuth></AuthSessionGate> },

    // Public pages — no auth required
    { path: routes.privacy, element: <SuspenseRoute><PrivacyPolicyScreen /></SuspenseRoute> },
    { path: routes.terms, element: <SuspenseRoute><TermsOfUseScreen /></SuspenseRoute> },
    { path: routes.support, element: <SuspenseRoute><SupportScreen /></SuspenseRoute> },
    { path: routes.zoomDocs, element: <SuspenseRoute><ZoomDocsScreen /></SuspenseRoute> },
    { path: routes.zoomReviewTestPlan, element: <SuspenseRoute><ZoomReviewTestPlanScreen /></SuspenseRoute> },

    // Protected app routes
    {
        element: <AuthSessionGate><RequireAuth /></AuthSessionGate>,
        children: [
            { index: true, element: <Navigate to={`/${routes.overview}`} replace /> },
            { path: routes.overview, element: <OverviewPage /> },
            { path: routes.work, element: <SchedulePage /> },
            { path: routes.telegram, element: <WorkspacePermissionRoute permission="can_manage_roles"><TelegramPage /></WorkspacePermissionRoute> },
            { path: routes.venueCatalog, element: <VenueCatalogPage /> },
            { path: routes.dailyQuotes, element: <WorkspacePermissionRoute permission="can_manage_roles"><DailyQuotesScreen /></WorkspacePermissionRoute> },
            { path: routes.settings, element: <SettingsScreen /> },
            { path: routes.members, element: <MembersRoute /> },
            { path: routes.schedule, element: <LegacyScheduleRoute /> },
            { path: routes.messageTemplateDetail, element: <MessageTemplateDetailScreen /> },
            { path: routes.scheduledMessages, element: <ScheduledMessagesLayout />, children: [
                { index: true, element: <ScheduledMessagesScreen /> },
                { path: 'new', element: <ScheduledMessageComposeScreen /> },
                { path: 'templates/*', element: <Navigate to={`/${routes.scheduledMessageNew}`} replace /> },
            ] },
            { path: routes.requests, element: <RequestsScreen /> },
            { path: routes.requestsDetail, element: <RequestDetailScreen /> },
            { path: routes.equipment, element: <EquipmentScreen /> },
            { path: routes.equipmentDetail, element: <EquipmentDetailScreen /> },
            { path: routes.bookings, element: <BookingsScreen /> },
            { path: routes.bookingDetail, element: <BookingDetailScreen /> },
            { path: routes.venues, element: <VenueBookingsScreen /> },
            { path: routes.venueBookingDetail, element: <VenueBookingDetailScreen /> },
            { path: routes.broadcasts, element: <BroadcastsScreen /> },
            { path: routes.streams, element: <StreamsScreen /> },
            { path: routes.streamDetail, element: <StreamDetailScreen /> },
            { path: routes.meetingDetail, element: <MeetingDetailScreen /> },
            { path: routes.checklists, element: <ChecklistsScreen /> },
            { path: routes.checklistTemplates, element: <ChecklistTemplatesScreen /> },
            { path: routes.checklistDetail, element: <ChecklistDetailScreen /> },
            { path: '*', element: (
                <Page>
                    <Page.Content width="standard" className="py-16">
                        <EmptyState
                            icon={<HelpCircle />}
                            headingLevel="h1"
                            title="Page not found"
                            description="Check the link or return to your workspace overview."
                            action={
                                <Button.Link variant="secondary" render={<Link to={`/${routes.overview}`} />}>
                                    Go to Overview
                                </Button.Link>
                            }
                        />
                    </Page.Content>
                </Page>
            ) },
        ],
    },
] }])

function App() {
    return <RouterProvider router={router} />
}

export default App
