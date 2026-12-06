import { canRevealYouTubeEncoder, redactYouTubeEncoderDetails } from "../streams/youtube-encoder-permission.js"
import { proxyYouTubeApiRequest } from "../youtube-api.js"
import { requireAuthenticatedUser } from "../auth-guard.js"
import { writeCorsHeaders } from "../cors.js"
import { requireWorkspacePermission } from "../workspace-access.js"
import { authorizeProviderRoute, prepareProviderBody, type ProviderRouteRule } from "../provider-route-policy.js"
import { providerAuthFailure, providerFailure } from "../provider-failure.js"
import { allowProviderProxyRequest } from "../provider-rate-limit.js"
import { observeApiRequest } from "../observability.js"
import { PROVIDER_RECORDS_PATH, resolveProviderRecordsResponse } from "../provider-records.js"
import { headerValue, normaliseHeaders, type ApiRequest, type ApiResponse as SharedApiResponse } from "../http.js"
import { YOUTUBE_THUMBNAIL_MAX_SIZE_BYTES } from "@moc/types/streams/stream-constants"

type ApiResponse = SharedApiResponse & { end: (body?: string | Uint8Array) => void; statusCode: number }

type YouTubeProxyDependencies = {
  authenticate: typeof requireAuthenticatedUser
  authorize: typeof requireWorkspacePermission
  proxyRequest: typeof proxyYouTubeApiRequest
  rateLimit: typeof allowProviderProxyRequest
  readRecords?: import("../provider-records.js").ProviderRecordsReader
}
const productionDependencies: YouTubeProxyDependencies = { authenticate: requireAuthenticatedUser, authorize: requireWorkspacePermission, proxyRequest: proxyYouTubeApiRequest, rateLimit: allowProviderProxyRequest }

const WORKSPACE_HEADER = "x-moc-workspace"
const ROUTE_PREFIX = "/api/youtube/v3"

const JSON_BODY_LIMIT = 256 * 1024
const THUMBNAIL_BODY_LIMIT = YOUTUBE_THUMBNAIL_MAX_SIZE_BYTES
export const YOUTUBE_ROUTES: readonly ProviderRouteRule[] = [
  { method: "GET", path: /^\/moc-records$/, query: ["id"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "GET", path: /^\/channels$/, query: ["part", "mine"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "GET", path: /^\/videoCategories$/, query: ["part", "regionCode"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "GET", path: /^\/playlists$/, query: ["part", "mine", "maxResults", "pageToken"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "GET", path: /^\/videos$/, query: ["part", "id"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "PUT", path: /^\/videos$/, query: ["part"], permission: "can_update", body: "json", maxBodyBytes: JSON_BODY_LIMIT },
  { method: "GET", path: /^\/liveBroadcasts$/, query: ["part", "id", "broadcastStatus", "broadcastType", "maxResults", "pageToken"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "POST", path: /^\/liveBroadcasts$/, query: ["part"], permission: "can_create", body: "json", maxBodyBytes: JSON_BODY_LIMIT },
  { method: "PUT", path: /^\/liveBroadcasts$/, query: ["part"], permission: "can_update", body: "json", maxBodyBytes: JSON_BODY_LIMIT },
  { method: "DELETE", path: /^\/liveBroadcasts$/, query: ["id"], permission: "can_delete", body: "none", maxBodyBytes: 0 },
  { method: "POST", path: /^\/liveBroadcasts\/bind$/, query: ["id", "part", "streamId"], permission: "can_update", body: "none", maxBodyBytes: 0 },
  { method: "GET", path: /^\/liveStreams$/, query: ["part", "id", "mine", "maxResults", "pageToken"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "POST", path: /^\/liveStreams$/, query: ["part"], permission: "can_create", body: "json", maxBodyBytes: JSON_BODY_LIMIT },
  { method: "DELETE", path: /^\/liveStreams$/, query: ["id"], permission: "can_delete", body: "none", maxBodyBytes: 0 },
  { method: "POST", path: /^\/thumbnails\/set$/, query: ["videoId", "uploadType"], permission: "can_update", body: "image", maxBodyBytes: THUMBNAIL_BODY_LIMIT },
  { method: "POST", path: /^\/playlistItems$/, query: ["part"], permission: "can_update", body: "json", maxBodyBytes: JSON_BODY_LIMIT },
  { method: "GET", path: /^\/playlistItems$/, query: ["part", "playlistId", "videoId", "maxResults", "pageToken"], permission: "can_read", body: "none", maxBodyBytes: 0 },
  { method: "DELETE", path: /^\/playlistItems$/, query: ["id"], permission: "can_update", body: "none", maxBodyBytes: 0 },
]

async function handleYouTubeProxy(request: ApiRequest, response: ApiResponse, dependencies: YouTubeProxyDependencies): Promise<void> {
  const isPreflight = request.method === "OPTIONS"
  writeCorsHeaders(request.headers, response, { preflight: isPreflight })
  if (isPreflight) {
    response.statusCode = 204
    response.end()
    return
  }

  response.setHeader("Content-Type", "application/json")
  let userId: string
  try {
    userId = (await dependencies.authenticate(normaliseHeaders(request.headers))).userId
  } catch (error) {
    const failure = providerAuthFailure(error)
    response.statusCode = failure.status
    response.end(JSON.stringify(failure.body))
    return
  }

  const workspaceId = headerValue(request.headers, WORKSPACE_HEADER)
  if (!workspaceId) {
    response.statusCode = 400
    response.end(JSON.stringify({ error: "Missing workspace context" }))
    return
  }

  try {
    const route = authorizeProviderRoute(request.method, request.url, ROUTE_PREFIX, YOUTUBE_ROUTES)
    await dependencies.authorize(userId, workspaceId, route.permission)
    const requested = new URL(route.path, "https://youtube.invalid")
    const encoderRead = request.method === "GET" && requested.pathname === "/liveStreams"
    const revealEncoder = !encoderRead || await canRevealYouTubeEncoder(userId, workspaceId, dependencies.authorize)
    if (requested.pathname === "/liveStreams" && requested.searchParams.get("part")?.split(",").some((part) => part.trim() === "cdn")) await dependencies.authorize(userId, workspaceId, "can_create")
    if (!await dependencies.rateLimit(response, userId, workspaceId, "youtube", request.method)) return
    if (route.path === PROVIDER_RECORDS_PATH || route.path.startsWith(`${PROVIDER_RECORDS_PATH}?`)) {
      const result = await resolveProviderRecordsResponse("youtube", route.path, workspaceId, dependencies.readRecords, userId)
      response.statusCode = result.status
      response.end(JSON.stringify(result.body))
      return
    }

    const prepared = prepareProviderBody(request.body, route.body, route.maxBodyBytes)
    const proxyResponse = await dependencies.proxyRequest({
      body: prepared.body,
      contentType: prepared.contentType ?? headerValue(request.headers, "content-type"),
      ifMatch: headerValue(request.headers, "if-match"),
      method: request.method ?? "GET",
      path: route.path,
      workspaceId,
      generation: headerValue(request.headers, "x-moc-integration-generation") ?? undefined,
    })
    response.statusCode = proxyResponse.status
    const contentType = proxyResponse.headers.get("content-type")
    if (contentType) response.setHeader("Content-Type", contentType)
    const body = new Uint8Array(await proxyResponse.arrayBuffer())
    response.end(Buffer.from(revealEncoder ? body : redactYouTubeEncoderDetails(body)))
  } catch (error) {
    console.error("YouTube proxy request failed:", error)
    const failure = providerFailure("YouTube", error)
    response.statusCode = failure.status
    response.end(JSON.stringify(failure.body))
  }
}

export function createYouTubeProxyHandler(dependencies: YouTubeProxyDependencies = productionDependencies): (request: ApiRequest, response: ApiResponse) => Promise<void> {
  return async function handler(request: ApiRequest, response: ApiResponse): Promise<void> {
    await observeApiRequest("youtube.proxy", request, response, async () => {
      await handleYouTubeProxy(request, response, dependencies)
    })
  }
}
export default createYouTubeProxyHandler()
