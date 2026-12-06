import { AuthError, AuthServiceUnavailableError } from "./auth-guard.js"
import { IntegrationNotConnectedError } from "./integration-access.js"
import { IntegrationStoreError } from "./integration-oauth-store.js"
import { ProviderConfigError, ProviderRequestTimeoutError } from "./provider-config.js"
import { ProviderRouteError } from "./provider-route-policy.js"
import { WorkspaceAccessError } from "./workspace-access.js"
import { YouTubeReauthRequiredError } from "./youtube-oauth.js"
import { ZoomReauthRequiredError, ZoomRedirectUriError } from "./zoom-oauth.js"
import { IntegrationConnectionChangedError } from '@moc/backend/integrations/connection-generation'

export type ProviderFailure = {
  status: number
  body: {
    error: string
    code: ProviderFailureCode
  }
}

export type ProviderFailureCode =
  | "invalid_request"
  | "forbidden"
  | "not_connected"
  | "reauth_required"
  | "misconfigured"
  | "provider_forbidden"
  | "provider_not_found"
  | "conflict"
  | "stale_connection"
  | "rate_limited"
  | "service_unavailable"
  | "upstream_timed_out"
  | "upstream_failed"

export type ProviderUpstreamFailureKind = "unauthorized" | "forbidden" | "not_found" | "conflict" | "rate_limited" | "invalid_request" | "failed"
export type ProviderValidationIssue = "title" | "description" | "embedding" | "scheduled_start_time" | "latency_preference" | "payload_size"

const PROVIDER_VALIDATION_MESSAGES: Readonly<Record<ProviderValidationIssue, string>> = {
  title: "Use a title between 1 and 100 characters and try again.",
  description: "Use 5,000 characters or fewer for the stream description.",
  embedding: "YouTube does not allow embedding for this broadcast. Turn off Allow embedding in Advanced settings and try again.",
  scheduled_start_time: "Choose a valid future start date and time.",
  latency_preference: "Choose a latency setting that works with the other broadcast settings.",
  payload_size: "Reduce the amount of information or choose a smaller thumbnail image, then try again.",
}

/** A sanitised third-party failure that is safe to map onto the public API. */
export class ProviderUpstreamError extends Error {
  readonly kind: ProviderUpstreamFailureKind
  readonly validationIssue: ProviderValidationIssue | null

  constructor(kind: ProviderUpstreamFailureKind, validationIssue: ProviderValidationIssue | null = null) {
    super("Provider request failed")
    this.name = "ProviderUpstreamError"
    this.kind = kind
    this.validationIssue = validationIssue
  }
}

/** A canonical read could not verify the data required for a local write. */
export class ProviderDataIncompleteError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ProviderDataIncompleteError"
  }
}

export function providerAuthFailure(error: unknown): { status: number; body: { error: string } } {
  if (error instanceof AuthServiceUnavailableError) return { status: error.status, body: { error: error.message } }
  if (error instanceof AuthError) return { status: 401, body: { error: "Unauthorized" } }
  return { status: 500, body: { error: "Authentication check failed" } }
}

/**
 * Maps a thrown proxy error onto the response the console can act on.
 *
 * Every one of these used to collapse into a bare 502, which made a missing
 * deployment variable, a workspace that never connected the provider, and a
 * dead refresh token indistinguishable from a transient Google outage — so the
 * console could only ever say "something failed". The `code` is the contract the
 * client branches on; the message is safe to show to a signed-in workspace
 * member and carries no secret, token or credential.
 */
export function providerFailure(providerLabel: string, error: unknown): ProviderFailure {
  if (error instanceof IntegrationConnectionChangedError) {
    return { status: 409, body: { error: error.message, code: 'stale_connection' } }
  }
  if (error instanceof ProviderRouteError) {
    return { status: 400, body: { error: error.message, code: "invalid_request" } }
  }

  if (error instanceof WorkspaceAccessError) {
    return { status: 403, body: { error: error.message, code: "forbidden" } }
  }

  if (error instanceof IntegrationNotConnectedError) {
    return { status: 409, body: { error: error.message, code: "not_connected" } }
  }

  if (error instanceof YouTubeReauthRequiredError || error instanceof ZoomReauthRequiredError) {
    return { status: 401, body: { error: error.message, code: "reauth_required" } }
  }

  if (error instanceof ProviderConfigError || error instanceof ZoomRedirectUriError) {
    return { status: 500, body: { error: error.message, code: "misconfigured" } }
  }

  if (error instanceof IntegrationStoreError) {
    return { status: 503, body: { error: "Integration credentials are temporarily unavailable", code: "service_unavailable" } }
  }

  if (error instanceof ProviderRequestTimeoutError) {
    return { status: 504, body: { error: `${providerLabel} did not respond in time`, code: "upstream_timed_out" } }
  }

  if (error instanceof ProviderUpstreamError) {
    if (error.kind === "conflict") {
      return { status: 409, body: { error: `${providerLabel} changed while you were saving. Reopen the editor to review the latest settings.`, code: "conflict" } }
    }
    if (error.kind === "unauthorized") {
      return { status: 401, body: { error: `${providerLabel} authorization was rejected; reconnect required`, code: "reauth_required" } }
    }
    if (error.kind === "forbidden") {
      return { status: 403, body: { error: `${providerLabel} rejected this request`, code: "provider_forbidden" } }
    }
    // Distinct from a transient failure on purpose: the console reconciles a
    // deleted meeting against this code, and treating "gone" as "try again
    // later" would leave the local row in place forever.
    if (error.kind === "not_found") {
      return { status: 404, body: { error: `${providerLabel} no longer has this item`, code: "provider_not_found" } }
    }
    if (error.kind === "rate_limited") {
      return { status: 429, body: { error: `${providerLabel} is temporarily rate limited`, code: "rate_limited" } }
    }
    if (error.kind === "invalid_request") {
      const validationMessage = error.validationIssue
        ? PROVIDER_VALIDATION_MESSAGES[error.validationIssue]
        : `${providerLabel} rejected these settings. Review them and try again.`
      return { status: 400, body: { error: validationMessage, code: "invalid_request" } }
    }
    return { status: 502, body: { error: `${providerLabel} is temporarily unavailable`, code: "upstream_failed" } }
  }

  return {
    status: 502,
    body: {
      error: `${providerLabel} request failed`,
      code: "upstream_failed",
    },
  }
}
