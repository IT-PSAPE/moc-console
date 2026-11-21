import { getIntegrationAccessToken, markIntegrationReauthRequiredForStoredToken } from "./integration-access.js"
import { fetchProvider, providerRequestBody, type ProviderResponse } from "./provider-config.js"
import { ProviderUpstreamError, type ProviderUpstreamFailureKind } from "./provider-failure.js"
import { ZoomReauthRequiredError } from "./zoom-oauth.js"

import { assertIntegrationGeneration, captureIntegrationGeneration } from "@moc/backend/integrations/connection-generation"
import { withActor } from "@moc/backend/database"

const ZOOM_API = "https://api.zoom.us/v2"

type ProxyZoomApiParams = {
  body?: Buffer
  contentType?: string | null
  method: string
  path: string
  workspaceId: string
  generation?: string
}

function isRateLimited(response: ProviderResponse, body: string): boolean {
  if (response.status === 429) return true
  const normalized = body.toLowerCase()
  return normalized.includes("rate limit") || normalized.includes("ratelimit") || normalized.includes("too many requests")
}

/** Zoom's error code for a meeting that does not exist. */
const MEETING_NOT_FOUND_CODE = 3001

/**
 * True only when Zoom itself states the resource is gone. Zoom answers a deleted
 * meeting with code 3001, as a 404 and sometimes as a 400, so the code — not the
 * status — is what proves absence.
 *
 * The console deletes a local meeting on the strength of this, so a bare status
 * is deliberately not enough: a platform 404 from a bad rewrite or a missing
 * function would otherwise read as "every meeting was cancelled".
 */
export function isZoomNotFoundBody(status: number, body: string): boolean {
  if (status !== 404 && status !== 400) return false
  try {
    return (JSON.parse(body) as { code?: unknown }).code === MEETING_NOT_FOUND_CODE
  } catch {
    return false
  }
}

export function isZoomMissingScopeBody(status: number, body: string): boolean {
  if (![400, 401, 403].includes(status)) return false
  try {
    const error = JSON.parse(body) as { code?: unknown; message?: unknown }
    return [4700, 4711].includes(Number(error.code)) && typeof error.message === "string" && /does not contain scopes/i.test(error.message)
  } catch { return false }
}

async function classifyZoomFailure(response: ProviderResponse): Promise<ProviderUpstreamError | ZoomReauthRequiredError> {
  const body = await response.text()
  if (isZoomMissingScopeBody(response.status, body)) return new ZoomReauthRequiredError("Reconnect Zoom to grant meeting read access. The Zoom app must include meeting:read:meeting.")
  if (response.status === 401) return new ProviderUpstreamError("unauthorized")
  if (isRateLimited(response, body)) return new ProviderUpstreamError("rate_limited")
  if (isZoomNotFoundBody(response.status, body)) return new ProviderUpstreamError("not_found")
  const kind: ProviderUpstreamFailureKind = response.status === 403 ? "forbidden" : "failed"
  return new ProviderUpstreamError(kind)
}

function buildRequestInit(body: Buffer | undefined, contentType: string | null | undefined, method: string, accessToken: string): RequestInit {
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` }
  if (contentType) headers["Content-Type"] = contentType
  const hasBody = body && method !== "GET" && method !== "HEAD"
  return {
    method,
    headers,
    body: hasBody ? providerRequestBody(body) : undefined,
  }
}

function removeHostStartUrls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(removeHostStartUrls)
  if (!value || typeof value !== "object") return value

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, nestedValue]) =>
      key === "start_url" ? [] : [[key, removeHostStartUrls(nestedValue)]],
    ),
  )
}

/**
 * Zoom returns a host-only `start_url` from meeting create, update, and list
 * endpoints. The proxy is the browser boundary, so remove it recursively from
 * every successful JSON response before the Console can receive it.
 */
export function sanitizeZoomProxyResponseBody(body: Uint8Array): Buffer {
  if (body.byteLength === 0) return Buffer.from(body)

  try {
    return Buffer.from(JSON.stringify(removeHostStartUrls(JSON.parse(Buffer.from(body).toString("utf8")))))
  } catch {
    throw new ProviderUpstreamError("failed")
  }
}

export async function proxyZoomApiRequest({ body, contentType, method, path, workspaceId, generation }: ProxyZoomApiParams): Promise<ProviderResponse> {
  const requestUrl = `${ZOOM_API}${path}`
  const expectedGeneration = generation ?? await captureIntegrationGeneration("zoom", workspaceId)
  let accessToken = await getIntegrationAccessToken("zoom", workspaceId, { generation: expectedGeneration })
  let providerResponse = await fetchProvider(requestUrl, buildRequestInit(body, contentType, method, accessToken))

  await withActor({ userId: null, workspaceId, role: "moc_worker" }, client => assertIntegrationGeneration("zoom", workspaceId, expectedGeneration, client))
  if (providerResponse.status === 401) {
    accessToken = await getIntegrationAccessToken("zoom", workspaceId, { forceRefresh: true, generation: expectedGeneration })
    providerResponse = await fetchProvider(requestUrl, buildRequestInit(body, contentType, method, accessToken))
    if (providerResponse.status === 401) await markIntegrationReauthRequiredForStoredToken("zoom", workspaceId, accessToken, undefined, expectedGeneration)
  }

  await withActor({ userId: null, workspaceId, role: "moc_worker" }, client => assertIntegrationGeneration("zoom", workspaceId, expectedGeneration, client))
  if (!providerResponse.ok) {
    const error = await classifyZoomFailure(providerResponse)
    if (error instanceof ZoomReauthRequiredError) await markIntegrationReauthRequiredForStoredToken("zoom", workspaceId, accessToken, undefined, expectedGeneration)
    throw error
  }
  return providerResponse
}
