import type { WorkspacePermission } from "./workspace-access.js"
import { ProviderRouteError, type ProviderBodyKind } from "./provider-request-body.js"

export { prepareProviderBody, ProviderRouteError } from "./provider-request-body.js"
export type { PreparedProviderBody, ProviderBodyKind } from "./provider-request-body.js"

export type ProviderRouteRule = {
  body: ProviderBodyKind
  maxBodyBytes: number
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  path: RegExp
  permission: WorkspacePermission
  query: readonly string[]
}

export type AuthorizedProviderRoute = {
  body: ProviderBodyKind
  maxBodyBytes: number
  path: string
  permission: WorkspacePermission
}

type ProviderRequestDetails = {
  pathname: string
  searchParams: URLSearchParams
}

/**
 * Single-segment endpoint for rewrites targeting the provider catchall.
 */
export const PROVIDER_PROXY_SEGMENT = "/_proxy"

/**
 * Parameter the *caller* puts the provider path in when it collapses a nested
 * path itself.
 */
export const PROVIDER_PATH_PARAM = "providerPath"

/**
 * Parameter the *deployment's* rewrites use for the same job. Deliberately a
 * different name: a rewrite still matches a URL the caller already collapsed,
 * and a shared name would leave two values on one parameter — the rewrite's
 * being the useless `_proxy` — with only luck deciding which one was read.
 */
export const REWRITTEN_PATH_PARAM = "rewrittenPath"

/** Matches a routing placeholder (`/[...path]`) left in a rewritten pathname. */
const PLACEHOLDER_SEGMENT = /^\/\[.+\]$/

/**
 * First usable provider path across both parameters, preferring the caller's.
 * Values naming the proxy segment itself are what a rewrite produces when it
 * re-matches an already-collapsed URL, and are ignored.
 */
function providerPathParam(searchParams: URLSearchParams): string | null {
  const sentinel = PROVIDER_PROXY_SEGMENT.slice(1)
  for (const name of [PROVIDER_PATH_PARAM, REWRITTEN_PATH_PARAM]) {
    for (const raw of searchParams.getAll(name)) {
      // A path that travelled through a rewrite can arrive still encoded.
      const value = (raw.includes("%") ? safeDecode(raw) : raw).trim()
      if (value && value !== sentinel) return value
    }
  }
  return null
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function providerRequestDetails(requestUrl: string | undefined, routePrefix: string): ProviderRequestDetails {
  let parsedUrl: URL
  try {
    parsedUrl = new URL(requestUrl ?? "/", "https://moc.invalid")
  } catch {
    throw new ProviderRouteError("Provider operation is not allowed")
  }

  const normalizedPrefix = `/${routePrefix.split("/").filter(Boolean).join("/")}`
  const familyPrefix = normalizedPrefix.slice(0, normalizedPrefix.lastIndexOf("/"))
  const underVersion = parsedUrl.pathname.startsWith(`${normalizedPrefix}/`)
  const familyRemainder = parsedUrl.pathname.slice(familyPrefix.length)
  const flatProxy = parsedUrl.pathname.startsWith(`${familyPrefix}/`)
    && (familyRemainder === PROVIDER_PROXY_SEGMENT || PLACEHOLDER_SEGMENT.test(familyRemainder))
  if (!underVersion && !flatProxy) throw new ProviderRouteError("Provider operation is not allowed")

  const remainder = flatProxy ? PROVIDER_PROXY_SEGMENT : parsedUrl.pathname.slice(normalizedPrefix.length)

  // A rewritten request has no provider path left in the URL — the pathname is
  // the rewrite target — so the parameter is the only source. It stays subject
  // to the same method, path and permission rules below, which is what makes
  // trusting it safe: it can only reach an operation the caller could already
  // have called directly.
  if (remainder === PROVIDER_PROXY_SEGMENT || PLACEHOLDER_SEGMENT.test(remainder)) {
    const provided = providerPathParam(parsedUrl.searchParams)
    if (!provided) throw new ProviderRouteError("Provider operation is not allowed")
    return {
      pathname: provided.startsWith("/") ? provided : `/${provided}`,
      searchParams: parsedUrl.searchParams,
    }
  }

  return {
    pathname: remainder,
    searchParams: parsedUrl.searchParams,
  }
}

export function authorizeProviderRoute(method: string | undefined, requestUrl: string | undefined, routePrefix: string, rules: readonly ProviderRouteRule[]): AuthorizedProviderRoute {
  const normalizedMethod = method?.toUpperCase()
  const { pathname, searchParams: requestSearchParams } = providerRequestDetails(requestUrl, routePrefix)
  const rule = rules.find((candidate) => candidate.method === normalizedMethod && candidate.path.test(pathname))

  if (!rule) throw new ProviderRouteError("Provider operation is not allowed")

  const allowedQuery = new Set(rule.query)
  const searchParams = new URLSearchParams()
  const seenQuery = new Set<string>()
  for (const [key, value] of requestSearchParams) {
    // The runtime adds its own routing metadata to the request URL (Vercel
    // appends the `[...path]` catch-all value, for example). The allow-list is
    // what reaches the provider, so anything outside it is dropped rather than
    // rejected: unknown keys never leave this function, and rejecting them only
    // makes the proxy break whenever the platform adds a new parameter.
    if (!allowedQuery.has(key)) continue
    if (seenQuery.has(key)) throw new ProviderRouteError("Provider query is not allowed")
    seenQuery.add(key)
    searchParams.set(key, value)
  }

  const search = searchParams.toString()
  return {
    body: rule.body,
    maxBodyBytes: rule.maxBodyBytes,
    path: `${pathname}${search ? `?${search}` : ""}`,
    permission: rule.permission,
  }
}
