import { Suspense } from 'react'
import type { ReactNode } from 'react'
import { createBrowserRouter, Link, matchPath, Navigate, RouterProvider, useLocation } from 'react-router-dom'
import { routes } from './screens/console-routes'
import { lazyRoute } from './lib/lazy-route'
import { routeModules } from './lib/route-modules'
import { prefetchRoute } from './lib/route-prefetch'
import { Page } from '@moc/ui/components/layout/page'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { Button } from '@moc/ui/components/controls/button'
import { Question as HelpCircle } from '@moc/ui/icons'
import { sessionHeadStart } from './data/fetch-session'
import { workspaceDirectoryHeadStart } from './data/fetch-workspaces'
import { useAuth } from './lib/auth-context'
import { useWorkspace } from './lib/workspace-context'
import { ConsoleBootScreen } from './components/feedback/console-boot-screen'
import { AuthSessionGate } from './screens/auth/auth-session-gate'
import { WorkspacePermissionRoute } from './components/routing/workspace-permission-route'
import { RoutePresentationLayout } from './components/routing/route-presentation-layout'
import { loginHref, readAuthReturnPath } from './lib/auth-return'

const StreamsScreen = lazyRoute(routeModules.streamsScreen)
const BroadcastsScreen = lazyRoute(routeModules.broadcastsScreen)
const StreamDetailScreen = lazyRoute(routeModules.streamDetailScreen)
const MeetingDetailScreen = lazyRoute(routeModules.meetingDetailScreen)
const BookingsScreen = lazyRoute(routeModules.bookingsScreen)
const BookingDetailScreen = lazyRoute(routeModules.bookingDetailScreen)
const VenueBookingsScreen = lazyRoute(routeModules.venueBookingsScreen)
const VenueBookingDetailScreen = lazyRoute(routeModules.venueBookingDetailScreen)
const EquipmentScreen = lazyRoute(routeModules.equipmentScreen)
const EquipmentDetailScreen = lazyRoute(routeModules.equipmentDetailScreen)
const RequestsScreen = lazyRoute(routeModules.requestsScreen)
const MembersScreen = lazyRoute(routeModules.membersScreen)
const OverviewPage = lazyRoute(routeModules.overviewPage)
const DailyQuotesScreen = lazyRoute(routeModules.dailyQuotesScreen)
const TelegramPage = lazyRoute(routeModules.telegramPage)
const VenueCatalogPage = lazyRoute(routeModules.venueCatalogPage)
const SchedulePage = lazyRoute(routeModules.schedulePage)
const RequestDetailScreen = lazyRoute(routeModules.requestDetailScreen)
const ChecklistsScreen = lazyRoute(routeModules.checklistsScreen)
const ChecklistTemplatesScreen = lazyRoute(routeModules.checklistTemplatesScreen)
const ChecklistDetailScreen = lazyRoute(routeModules.checklistDetailScreen)
const AuthenticatedApp = lazyRoute(routeModules.authenticatedApp)
const LoginScreen = lazyRoute(routeModules.loginScreen)
const PrivacyPolicyScreen = lazyRoute(routeModules.privacyPolicyScreen)
const TermsOfUseScreen = lazyRoute(routeModules.termsOfUseScreen)
const SupportScreen = lazyRoute(routeModules.supportScreen)
const ZoomDocsScreen = lazyRoute(routeModules.zoomDocsScreen)
const ZoomReviewTestPlanScreen = lazyRoute(routeModules.zoomReviewTestPlanScreen)
const SettingsScreen = lazyRoute(routeModules.settingsScreen)
const MessageTemplateDetailScreen = lazyRoute(routeModules.messageTemplateDetailScreen)
const ScheduledMessagesLayout = lazyRoute(routeModules.scheduledMessagesLayout)
const ScheduledMessagesScreen = lazyRoute(routeModules.scheduledMessagesScreen)
const ScheduledMessageComposeScreen = lazyRoute(routeModules.scheduledMessageComposeScreen)

const publicPaths = [routes.login, routes.privacy, routes.terms, routes.support, routes.zoomDocs, routes.zoomReviewTestPlan]

// Signed-in screens need the app shell and the workspace list, so ask for them beside the session instead of after it. Sign-in and public pages skip this.
if (!publicPaths.some((path) => matchPath(path, window.location.pathname))) {
    sessionHeadStart.start()
    workspaceDirectoryHeadStart.start()
    routeModules.authenticatedApp().catch(() => undefined)
    const { pathname } = window.location
    if (pathname === '/') prefetchRoute(`/${routes.overview}`)
    else if (matchPath(routes.schedule, pathname)) prefetchRoute(`/${routes.work}`)
    else prefetchRoute(pathname)
}

function SuspenseRoute({ children }: { children: ReactNode }) {
    return <Suspense fallback={<ConsoleBootScreen />}>{children}</Suspense>
}

function RequireAuth() {
    const { session } = useAuth()
    const { pathname, search, hash } = useLocation()

    if (!session) {
        return <Navigate to={loginHref(`${pathname}${search}${hash}`, window.location.origin)} replace />
    }

    return <SuspenseRoute><AuthenticatedApp /></SuspenseRoute>
}

function RedirectIfAuth({ children }: { children: ReactNode }) {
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
                <Page.Message>
                    <EmptyState
                        icon={<HelpCircle />}
                        headingLevel="h1"
                        title="Page not found"
                        action={
                            <Button.Link variant="secondary" render={<Link to={`/${routes.overview}`} />}>
                                Go to Overview
                            </Button.Link>
                        }
                    />
                </Page.Message>
            ) },
        ],
    },
] }])

function App() {
    return <RouterProvider router={router} />
}

export default App
