import type { ApiRequest, ApiResponse } from "../http.js"
import { consumeRateLimit, hashRateLimitRequestSubject, RATE_LIMIT_POLICIES, writeRateLimitExceeded, writeRateLimitUnavailable } from "../rate-limit.js"

export function publicOperationRateLimitSubject(request: ApiRequest, capability: string, operation: string): string {
  const mutation = capability === "publicSubmissions" && operation.startsWith("submit")
  // A congregation shares one address: open streams and reads each get the whole allowance.
  const category = capability === "broadcasts" ? operation === "events" ? "broadcast-events" : "broadcast-read" : mutation ? "submission-mutation" : "submission-lookup"
  // Public workspace and broadcast IDs must not grant fresh per-client buckets.
  return hashRateLimitRequestSubject(request, ["platform", capability, category])
}

export async function guardPublicOperation(request: ApiRequest, response: ApiResponse, capability: string, operation: string): Promise<boolean> {
  const mutation = capability === "publicSubmissions" && operation.startsWith("submit")
  const policy = capability === "broadcasts" ? RATE_LIMIT_POLICIES.publicBroadcastRead
    : mutation ? RATE_LIMIT_POLICIES.publicSubmissionMutation : RATE_LIMIT_POLICIES.publicSubmissionLookup
  try {
    const decision = await consumeRateLimit(policy, publicOperationRateLimitSubject(request, capability, operation))
    if (!decision.allowed) { writeRateLimitExceeded(response, decision); return false }
    return true
  } catch { writeRateLimitUnavailable(response); return false }
}
