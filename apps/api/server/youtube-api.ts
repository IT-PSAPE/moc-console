import { getIntegrationAccessToken, markIntegrationReauthRequiredForStoredToken } from "./integration-access.js"
import { fetchProvider, providerRequestBody, type ProviderResponse } from "./provider-config.js"
import { ProviderUpstreamError, type ProviderUpstreamFailureKind, type ProviderValidationIssue } from "./provider-failure.js"
import { checkIntegrationGeneration, resolveIntegrationGeneration } from "./integration-operation.js"

const YOUTUBE_API = "https://www.googleapis.com/youtube/v3"
const YOUTUBE_UPLOAD_API = "https://www.googleapis.com/upload/youtube/v3"

type ProxyYouTubeApiParams = {
  body?: Buffer
  contentType?: string | null
  ifMatch?: string | null
  method: string
  path: string
  workspaceId: string
  generation?: string
}

function isQuotaFailure(body: string): boolean {
  const normalized = body.toLowerCase()
  return normalized.includes("quota") || normalized.includes("rate limit") || normalized.includes("ratelimit")
}

const YOUTUBE_VALIDATION_ISSUES: Readonly<Record<string, ProviderValidationIssue>> = {
  invalidTitle: "title",
  titleRequired: "title",
  invalidDescription: "description",
  invalidEmbedSetting: "embedding",
  invalidScheduledStartTime: "scheduled_start_time",
  scheduledStartTimeRequired: "scheduled_start_time",
  invalidLatencyPreferenceOptions: "latency_preference",
}

function youtubeValidationIssue(body: string): ProviderValidationIssue | null {
  try {
    const payload = JSON.parse(body) as {
      error?: {
        errors?: Array<{ reason?: unknown }>
      }
    }
    for (const error of payload.error?.errors ?? []) {
      if (typeof error.reason === "string" && Object.hasOwn(YOUTUBE_VALIDATION_ISSUES, error.reason)) {
        return YOUTUBE_VALIDATION_ISSUES[error.reason]
      }
    }
  } catch {
    return null
  }
  return null
}

async function classifyYouTubeFailure(response: ProviderResponse): Promise<ProviderUpstreamError> {
  if (response.status === 412) return new ProviderUpstreamError("conflict")
  if (response.status === 401) return new ProviderUpstreamError("unauthorized")
  if (response.status === 429) return new ProviderUpstreamError("rate_limited")
  if (response.status === 403) {
    const body = await response.text()
    const kind: ProviderUpstreamFailureKind = isQuotaFailure(body) ? "rate_limited" : "forbidden"
    return new ProviderUpstreamError(kind)
  }
  if (response.status === 413) return new ProviderUpstreamError("invalid_request", "payload_size")
  if ([400, 415, 422].includes(response.status)) {
    const body = await response.text()
    return new ProviderUpstreamError("invalid_request", youtubeValidationIssue(body))
  }
  return new ProviderUpstreamError("failed")
}

function buildRequestInit(body: Buffer | undefined, contentType: string | null | undefined, method: string, accessToken: string, ifMatch?: string | null): RequestInit {
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` }
  if (contentType) headers["Content-Type"] = contentType
  if (ifMatch) headers["If-Match"] = ifMatch
  const hasBody = body && method !== "GET" && method !== "HEAD"
  return {
    method,
    headers,
    body: hasBody ? providerRequestBody(body) : undefined,
  }
}

export async function proxyYouTubeApiRequest({ body, contentType, ifMatch, method, path, workspaceId, generation: captured }: ProxyYouTubeApiParams): Promise<ProviderResponse> {
  const generation = await resolveIntegrationGeneration("youtube", workspaceId, captured)
  const baseUrl = path.startsWith("/thumbnails/") ? YOUTUBE_UPLOAD_API : YOUTUBE_API
  const requestUrl = `${baseUrl}${path}`
  let accessToken = await getIntegrationAccessToken("youtube", workspaceId, { generation })
  let providerResponse = await fetchProvider(requestUrl, buildRequestInit(body, contentType, method, accessToken, ifMatch))

  // An access token can be revoked before its advertised expiry. Refresh once
  // and retry the exact request; a second 401 means the connection must be
  // re-authorised rather than repeatedly retried.
  if (providerResponse.status === 401) {
    accessToken = await getIntegrationAccessToken("youtube", workspaceId, { forceRefresh: true, generation })
    providerResponse = await fetchProvider(requestUrl, buildRequestInit(body, contentType, method, accessToken, ifMatch))
    if (providerResponse.status === 401) await markIntegrationReauthRequiredForStoredToken("youtube", workspaceId, accessToken, undefined, generation)
  }

  await checkIntegrationGeneration("youtube", workspaceId, generation)
  if (!providerResponse.ok) throw await classifyYouTubeFailure(providerResponse)
  return providerResponse
}
