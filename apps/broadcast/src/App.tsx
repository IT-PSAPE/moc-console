import { createBrowserRouter, matchPath, RouterProvider } from "react-router-dom"
import { publicBroadcastQuery } from "@/features/use-public-broadcast"
import { queryClient } from "@/lib/query-client"
import { BroadcastRouteFallback } from "./screens/broadcast-route-fallback"
import { routes } from "./screens/broadcast-routes"
import { HomeScreen } from "./screens/home-screen"
import { PublicBroadcastScreen } from "./screens/public-broadcast-screen"

const router = createBrowserRouter([
  {
    errorElement: <BroadcastRouteFallback title="Broadcast page unavailable" description="An error occurred while loading this page." />,
    children: [
      { path: routes.home, element: <HomeScreen /> },
      { path: routes.broadcast, element: <PublicBroadcastScreen /> },
      { path: routes.notFound, element: <BroadcastRouteFallback title="Page not found" description="Check the broadcast link and try opening it again." /> },
    ],
  },
])

// Ask for the playlist while the page is still rendering for the first time.
const openedSlug = matchPath(routes.broadcast, window.location.pathname)?.params.slug
if (openedSlug) void queryClient.prefetchQuery(publicBroadcastQuery(openedSlug))

function App() {
  return <RouterProvider router={router} />
}

export default App
