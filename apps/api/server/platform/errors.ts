import { AuthError, AuthServiceUnavailableError } from "../auth-guard.js"
import { ProviderDataIncompleteError } from "../provider-failure.js"
import { WorkspaceAccessError } from "../workspace-access.js"

type PlatformFailure = { status: number; code: string; message: string; details?: { deniedWorkspacePermission: string } }

export function platformFailure(error: unknown): PlatformFailure {
  if (!(error instanceof Error)) return { status: 500, code: "unavailable", message: "Operation unavailable" }
  if (error instanceof ProviderDataIncompleteError) return { status: 502, code: "upstream_failed", message: error.message }
  const details = error as Error & { status?: number; code?: string }
  const status = details.status
  if (status && status >= 400 && status < 500) {
    return { status, code: details.code ?? "invalid_input", message: error.message }
  }
  if (error instanceof AuthError) return { status: 401, code: "unauthenticated", message: "Sign in required" }
  if (error instanceof AuthServiceUnavailableError) return { status: error.status, code: error.code, message: error.message }
  if (error instanceof WorkspaceAccessError || details.code === "42501") {
    const denied = error instanceof WorkspaceAccessError ? error.deniedPermission : undefined
    return { status: 403, code: "forbidden", message: "Insufficient permission", ...(denied && { details: { deniedWorkspacePermission: denied } }) }
  }
  if (details.code === "MV001") return { status: 409, code: "venue_event_unavailable", message: error.message }
  if (details.code === "MV002") return { status: 409, code: "venue_unavailable", message: error.message }
  if (details.code === "MV003") return { status: 409, code: "venue_slot_conflict", message: error.message }
  if (details.code === "MB001") return { status: 409, code: "booking_handover_review_required", message: error.message }
  if (details.code === "MB002") return { status: 409, code: "booking_equipment_unavailable", message: error.message }
  if (details.code === "MB003") return { status: 409, code: "stale_booking", message: error.message }
  if (details.code === "23505" || details.code === "23503") {
    return { status: 409, code: "conflict", message: "This change conflicts with an existing record" }
  }
  if (["22P02", "22007", "22008", "22003", "23502", "23514"].includes(details.code ?? "")) {
    return { status: 400, code: "invalid_input", message: "Invalid operation input" }
  }
  if (details.code === "P0001") return { status: 400, code: "invalid_operation", message: error.message }
  if (/not found$/i.test(error.message)) return { status: 404, code: "not_found", message: error.message }
  if (/^(invalid|unexpected|no .*fields|expected|missing)/i.test(error.message)) {
    return { status: 400, code: "invalid_input", message: error.message }
  }
  return { status: 500, code: "unavailable", message: "Operation unavailable" }
}
