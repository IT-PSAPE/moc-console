import { lazy, Suspense } from 'react'
import { createBrowserRouter, Link, matchPath, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import { routes, workspaceLinkParam } from './screens/console-routes'
import { Page } from '@moc/ui/components/layout/page'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { Button } from '@moc/ui/components/controls/button'
import { Lock, Question as HelpCircle } from '@phosphor-icons/react'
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
import { AuthSessionGate } from './screens/auth/auth-session-gate'
import { ResourceLoadError } from './components/feedback/resource-load-error'
import { WorkspaceAccessRequired } from './screens/auth/workspace-access-required'
import { UserPreferencesProvider } from './features/preferences/user-preferences-provider'
import { WorkspacePermissionRoute } from './components/routing/workspace-permission-route'
import { useSignOut } from './hooks/use-sign-out'
import { loginHref, readAuthReturnPath } from './lib/auth-return'

const StreamsScreen = lazy(() => import('@/screens/streams/page').then((m) => ({ default: m.StreamsScreen })))
const BroadcastsScreen = lazy(() => import('@/screens/broadcasts/page').then((m) => ({ default: m.BroadcastsScreen })))
const StreamDetailScreen = lazy(() => import('@/screens/streams/stream-detail/page').then((m) => ({ default: m.StreamDetailScreen })))
const MeetingDetailScreen = lazy(() => import('@/screens/streams/meeting-detail/page').then((m) => ({ default: m.MeetingDetailScreen })))
const BookingsScreen = lazy(() => import('@/screens/bookings/page').then((m) => ({ default: m.BookingsScreen })))
const BookingDetailScreen = lazy(() => import('@/screens/bookings/detail/page').then((m) => ({ default: m.BookingDetailScreen })))
const VenueBookingsScreen = lazy(() => import('@/screens/venues/page').then((m) => ({ default: m.VenueBookingsScreen })))
const VenueBookingDetailScreen = lazy(() => import('@/screens/venues/detail/page').then((m) => ({ default: m.VenueBookingDetailScreen })))
const EquipmentScreen = lazy(() => import('@/screens/equipment/page').then((m) => ({ default: m.EquipmentScreen })))
const EquipmentDetailScreen = lazy(() => import('@/screens/equipment/detail/page').then((m) => ({ default: m.EquipmentDetailScreen })))
const RequestsScreen = lazy(() => import('@/screens/requests/page').then((m) => ({ default: m.RequestsScreen })))
const MembersScreen = lazy(() => import('@/screens/members/page').then((m) => ({ default: m.MembersScreen })))
const OverviewPage = lazy(() => import('@/screens/overview/page').then((m) => ({ default: m.OverviewPage })))
const DailyQuotesScreen = lazy(() => import('@/screens/daily-quotes/page').then((m) => ({ default: m.DailyQuotesScreen })))
const TelegramPage = lazy(() => import('@/screens/telegram/page').then((m) => ({ default: m.TelegramPage })))
const VenueCatalogPage = lazy(() => import('@/screens/venue-catalog/page').then((m) => ({ default: m.VenueCatalogPage })))
const SchedulePage = lazy(() => import('@/screens/schedule/page').then((m) => ({ default: m.SchedulePage })))
const RequestDetailScreen = lazy(() => import('@/screens/requests/detail/page').then((m) => ({ default: m.RequestDetailScreen })))
const ChecklistsScreen = lazy(() => import('@/screens/checklists/page').then((m) => ({ default: m.ChecklistsScreen })))
const ChecklistTemplatesScreen = lazy(() => import('@/screens/checklists/templates/page').then((m) => ({ default: m.ChecklistTemplatesScreen })))
const ChecklistDetailScreen = lazy(() => import('@/screens/checklists/detail/page').then((m) => ({ default: m.ChecklistDetailScreen })))
const LoginScreen = lazy(() => import('./screens/auth/login').then((m) => ({ default: m.LoginScreen })))
const PrivacyPolicyScreen = lazy(() => import('./screens/public/privacy').then((m) => ({ default: m.PrivacyPolicyScreen })))
const TermsOfUseScreen = lazy(() => import('./screens/public/terms').then((m) => ({ default: m.TermsOfUseScreen })))
const SupportScreen = lazy(() => import('./screens/public/support').then((m) => ({ default: m.SupportScreen })))
const ZoomDocsScreen = lazy(() => import('./screens/public/zoom-docs').then((m) => ({ default: m.ZoomDocsScreen })))
const ZoomReviewTestPlanScreen = lazy(() => import('./screens/public/zoom-review-test-plan').then((m) => ({ default: m.ZoomReviewTestPlanScreen })))
const SettingsScreen = lazy(() => import('./screens/account/settings/page').then((m) => ({ default: m.SettingsScreen })))
const MessageTemplateDetailScreen = lazy(() => import('./screens/account/settings/message-templates/detail/page').then((m) => ({ default: m.MessageTemplateDetailScreen })))
const ScheduledMessagesLayout = lazy(() => import('./screens/scheduled-messages/layout').then((m) => ({ default: m.ScheduledMessagesLayout })))
const ScheduledMessagesScreen = lazy(() => import('./screens/scheduled-messages/page').then((m) => ({ default: m.ScheduledMessagesScreen })))
const ScheduledMessageComposeScreen = lazy(() => import('./screens/scheduled-messages/compose/page').then((m) => ({ default: m.ScheduledMessageComposeScreen })))

const workspaceLinkRoutes = [routes.requestsDetail, routes.equipmentDetail, routes.bookingDetail, routes.checklistDetail, routes.venueBookingDetail]

function SuspenseRoute({ children }: { children: React.ReactNode }) {
    return <Suspense fallback={<Page.Loading />}>{children}</Suspense>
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
        return <Page.Loading />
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

const router = createBrowserRouter([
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
])

function App() {
    return <RouterProvider router={router} />
}

export default App
