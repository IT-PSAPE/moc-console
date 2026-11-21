import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { routes } from './screens/console-routes'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import { useSystemTheme } from '@moc/ui/hooks/use-system-theme'

const HomeScreen = lazy(() => import('@/screens/home-screen').then((module) => ({ default: module.HomeScreen })))
const RequestScreen = lazy(() => import('@/screens/request-screen').then((module) => ({ default: module.RequestScreen })))
const BookingScreen = lazy(() => import('@/screens/booking-screen').then((module) => ({ default: module.BookingScreen })))
const VenueScreen = lazy(() => import('@/screens/venue-screen').then((module) => ({ default: module.VenueScreen })))
const ConfirmationScreen = lazy(() => import('@/screens/confirmation-screen').then((module) => ({ default: module.ConfirmationScreen })))
const TrackScreen = lazy(() => import('@/screens/track-screen').then((module) => ({ default: module.TrackScreen })))
const MiniAppScreen = lazy(() => import('@/screens/telegram/mini-app-screen').then((module) => ({ default: module.MiniAppScreen })))
const NotFoundScreen = lazy(() => import('@/screens/not-found-screen').then((module) => ({ default: module.NotFoundScreen })))
const ErrorScreen = lazy(() => import('@/screens/error-screen').then((module) => ({ default: module.ErrorScreen })))

const router = createBrowserRouter([
    { path: routes.publicHome, element: <HomeScreen />, errorElement: <ErrorScreen /> },
    { path: routes.publicRequest, element: <RequestScreen />, errorElement: <ErrorScreen /> },
    { path: routes.publicBooking, element: <BookingScreen />, errorElement: <ErrorScreen /> },
    { path: routes.publicVenue, element: <VenueScreen />, errorElement: <ErrorScreen /> },
    { path: routes.publicConfirmation, element: <ConfirmationScreen />, errorElement: <ErrorScreen /> },
    { path: routes.publicTrack, element: <TrackScreen />, errorElement: <ErrorScreen /> },
    { path: routes.telegramMiniApp, element: <MiniAppScreen />, errorElement: <ErrorScreen /> },
    { path: `${routes.telegramMiniApp}/*`, element: <MiniAppScreen />, errorElement: <ErrorScreen /> },
    { path: '*', element: <NotFoundScreen /> },
])

function App() {
    useSystemTheme()

    return (
        <Suspense fallback={<main className="flex min-h-dvh items-center justify-center"><Spinner size="lg" /></main>}>
            <RouterProvider router={router} />
        </Suspense>
    )
}

export default App
