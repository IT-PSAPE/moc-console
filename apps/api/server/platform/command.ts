import { MAX_BROADCAST_COMMAND_BYTES } from "@moc/types/broadcast/broadcast-constants"
import { MAX_PUBLIC_SUBMISSION_BODY_BYTES } from "../public-submissions/input.js"
import { hasBoundedJsonBody, headerValue, type ApiRequest } from "../http.js"
import { objectInput, PlatformInputError, stringField, uuidField } from "./input.js"

export type PlatformCommand = {
  capability: string
  operation: string
  input: unknown
  workspaceId: string
  activitySessionId?: string
}

const checklistSessionOperations = new Set(["save", "addAssignee", "removeAssignee", "addMember", "removeMember", "clearAssignments", "resetRun"])

export function parseCommand(request: ApiRequest): PlatformCommand {
  let body = request.body
  if (typeof body === "string") {
    try { body = JSON.parse(body) as unknown } catch { throw new PlatformInputError("Invalid JSON") }
  }
  const publicSubmission = request.query?.capability === "publicSubmissions"
    && body !== null && typeof body === "object" && "operation" in body
    && ["submitRequest", "submitBooking", "submitVenueBooking"].includes(String(body.operation))
  const maxBodyBytes = publicSubmission ? MAX_PUBLIC_SUBMISSION_BODY_BYTES
    : request.query?.capability === "broadcasts" ? MAX_BROADCAST_COMMAND_BYTES : 64 * 1024
  if (!hasBoundedJsonBody(request, maxBodyBytes, body)) {
    throw Object.assign(new PlatformInputError("Request body too large"), { status: 413 })
  }
  const command = objectInput(body, ["operation", "input"])
  const capability = request.query?.capability
  if (typeof capability !== "string" || !/^[a-zA-Z][a-zA-Z-]{0,63}$/.test(capability)) {
    throw new PlatformInputError("Invalid capability")
  }
  const operation = stringField(command, "operation")
  if (!/^[a-zA-Z][a-zA-Z.]{0,63}$/.test(operation)) throw new PlatformInputError("Invalid operation")
  const input = command.input ?? null
  const headerWorkspace = headerValue(request.headers, "x-moc-workspace")
  const inputWorkspace = input && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>).workspaceId : undefined
  if (inputWorkspace !== undefined && typeof inputWorkspace !== "string") {
    throw new PlatformInputError("Invalid workspaceId")
  }
  if (headerWorkspace && inputWorkspace && headerWorkspace !== inputWorkspace) {
    throw new PlatformInputError("Workspace context does not match input")
  }
  const workspace = headerWorkspace ?? inputWorkspace
  const workspaceId = workspace ? uuidField({ workspace }, "workspace") : ""
  if (capability === "checklists" && checklistSessionOperations.has(operation)
      && input && typeof input === "object" && !Array.isArray(input) && Object.hasOwn(input, "activitySessionId")) {
    const record = input as Record<string, unknown>
    const activitySessionId = uuidField(record, "activitySessionId").toLowerCase()
    const payload = { ...record }
    delete payload.activitySessionId
    return { capability, operation, input: payload, workspaceId, activitySessionId }
  }
  return { capability, operation, input, workspaceId }
}
