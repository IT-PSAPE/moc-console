type RateLimitFailureMode = "open" | "closed"

export type RateLimitPolicyName =
  | "public_notification_wake"
  | "signed_ingest"
  | "oauth_mutation"
  | "provider_proxy_read"
  | "provider_proxy_write"
  | "telegram_webhook"
  | "telegram_mini_app"
  | "authenticated_notification_mutation"
  | "public_broadcast_read"
  | "public_submission_lookup"
  | "public_submission_mutation"

export type RateLimitPolicy = {
  name: RateLimitPolicyName
  limit: number
  windowSeconds: number
  failureMode: RateLimitFailureMode
}

export const RATE_LIMIT_POLICIES = {
  publicNotificationWake: {
    name: "public_notification_wake",
    limit: 12,
    windowSeconds: 60,
    failureMode: "closed",
  },
  signedIngest: {
    name: "signed_ingest",
    limit: 120,
    windowSeconds: 60,
    failureMode: "closed",
  },
  oauthMutation: {
    name: "oauth_mutation",
    limit: 20,
    windowSeconds: 300,
    failureMode: "closed",
  },
  providerProxyRead: {
    name: "provider_proxy_read",
    limit: 120,
    windowSeconds: 60,
    failureMode: "open",
  },
  providerProxyWrite: {
    name: "provider_proxy_write",
    limit: 30,
    windowSeconds: 300,
    failureMode: "closed",
  },
  telegramWebhook: {
    name: "telegram_webhook",
    limit: 100,
    windowSeconds: 60,
    failureMode: "closed",
  },
  telegramMiniApp: {
    name: "telegram_mini_app",
    limit: 60,
    windowSeconds: 60,
    failureMode: "closed",
  },
  authenticatedNotificationMutation: {
    name: "authenticated_notification_mutation",
    limit: 30,
    windowSeconds: 60,
    failureMode: "closed",
  },
  publicSubmissionLookup: {
    name: "public_submission_lookup",
    limit: 20,
    windowSeconds: 60,
    failureMode: "closed",
  },
  publicBroadcastRead: {
    name: "public_broadcast_read",
    limit: 600,
    windowSeconds: 60,
    failureMode: "closed",
  },
  publicSubmissionMutation: {
    name: "public_submission_mutation",
    limit: 8,
    windowSeconds: 300,
    failureMode: "closed",
  },
} as const satisfies Record<string, RateLimitPolicy>

export type RateLimitDecision = {
  allowed: boolean
  limit: number
  remaining: number | null
  retryAfterSeconds: number | null
  degraded: boolean
}

export type RateLimitStore = {
  consume: (policy: RateLimitPolicyName, subjectHash: string) => Promise<unknown>
}

export class RateLimitUnavailableError extends Error {
  constructor() {
    super("Rate limiting is temporarily unavailable")
    this.name = "RateLimitUnavailableError"
  }
}
