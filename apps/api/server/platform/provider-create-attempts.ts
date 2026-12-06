import { randomUUID } from "node:crypto"
import type { ProviderCreateAttempt, ProviderCreateStage } from "@moc/types/streams/provider-create-attempt"
import { assertIntegrationGeneration, captureIntegrationGeneration } from "@moc/backend/integrations/connection-generation"
import type { PlatformContext, PlatformOperation } from "./context.js"
import { objectInput, PlatformInputError, stringField, uuidField } from "./input.js"
import { DestinationInputError, parseNotificationDestinations } from "../notifications/destination-input.js"

type Row = { id: string; local_id: string; workspace_id: string; provider: "youtube" | "zoom"; generation: string; fingerprint: string; notify_destinations: ProviderCreateAttempt["notifyDestinations"]; stage: ProviderCreateStage; operation: string | null; remote_ids: ProviderCreateAttempt["remoteIds"]; message: string | null; revision: number }
function conflict(message: string): never { throw Object.assign(new Error(message), { status: 409, code: "conflict" }) }
function toAttempt(row: Row): ProviderCreateAttempt {
  return { id: row.id, localId: row.local_id, workspaceId: row.workspace_id, provider: row.provider, generation: row.generation, fingerprint: row.fingerprint, notifyDestinations: row.notify_destinations, stage: row.stage, operation: row.operation, remoteIds: row.remote_ids, message: row.message, revision: row.revision }
}

async function guard(context: PlatformContext, input: Record<string, unknown>): Promise<{ provider: "youtube" | "zoom"; generation: string }> {
  const provider = stringField(input, "provider")
  if (provider !== "youtube" && provider !== "zoom") throw new Error("Invalid provider")
  const generation = input.generation === undefined ? await captureIntegrationGeneration(provider, context.workspaceId, context.db) : uuidField(input, "generation")
  await assertIntegrationGeneration(provider, context.workspaceId, generation, context.db)
  return { provider, generation }
}

const begin: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  const input = objectInput(value, ["id", "localId", "provider", "generation", "fingerprint", "notifyDestinations"])
  const { provider, generation } = await guard(context, input)
  let id = uuidField(input, "id")
  let localId = uuidField(input, "localId")
  const fingerprint = stringField(input, "fingerprint")
  if (fingerprint.length > 128) throw new Error("Invalid fingerprint")
  await context.db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`${context.workspaceId}:${context.userId}:${provider}`])
  const existing = await context.db.query<Row>("SELECT * FROM public.provider_create_attempts WHERE workspace_id=$1 AND created_by=$2 AND provider=$3 AND stage <> 'reviewed' ORDER BY created_at DESC LIMIT 1 FOR UPDATE", [context.workspaceId, context.userId, provider])
  const current = existing.rows[0]
  if (current) {
    const intentChanged = current.generation !== generation || current.fingerprint !== fingerprint
    // Revision one belongs to a fresh create that another tab may still be starting.
    const compensatedYouTubeReceipt = provider === "youtube" && current.stage === "ready"
      && current.revision > 1 && Object.keys(current.remote_ids).length === 0
    if (!intentChanged || !compensatedYouTubeReceipt) return toAttempt(current)
    const reviewed = await context.db.query<{ id: string }>(
      "UPDATE public.provider_create_attempts SET stage='reviewed',revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 AND workspace_id=$2 AND created_by=$3 AND revision=$4 AND stage='ready' AND remote_ids='{}'::jsonb RETURNING id",
      [current.id, context.workspaceId, context.userId, current.revision],
    )
    if (!reviewed.rows[0]) conflict("The compensated YouTube attempt changed. Reopen the form before starting another creation.")
    id = randomUUID()
    localId = randomUUID()
  }
  let destinations: ProviderCreateAttempt["notifyDestinations"] = null
  if (input.notifyDestinations !== undefined) {
    try { destinations = parseNotificationDestinations(input.notifyDestinations) ?? [] }
    catch (error) {
      if (error instanceof DestinationInputError) throw new PlatformInputError(error.message)
      throw error
    }
  }
  const inserted = await context.db.query<Row>(
    "INSERT INTO public.provider_create_attempts(id,local_id,workspace_id,created_by,provider,generation,fingerprint,notify_destinations) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
    [id, localId, context.workspaceId, context.userId, provider, generation, fingerprint, destinations === null ? null : JSON.stringify(destinations)],
  )
  return toAttempt(inserted.rows[0])
} }

const checkpoint: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  const input = objectInput(value, ["id", "provider", "generation", "revision", "stage", "operation", "remoteIds", "message"])
  const { provider, generation } = await guard(context, input)
  const stage = stringField(input, "stage")
  if (!["ready", "creating", "remote", "persisting", "complete", "unconfirmed"].includes(stage)) throw new Error("Invalid stage")
  if (!Number.isInteger(input.revision) || Number(input.revision) < 1) throw new Error("Invalid revision")
  const remoteIds = objectInput(input.remoteIds, ["broadcastId", "streamId", "meetingId"])
  if (Object.values(remoteIds).some((id) => typeof id !== "string" || id.length > 255)) throw new Error("Invalid remote IDs")
  const operation = input.operation == null ? null : stringField(input, "operation")
  const message = input.message == null ? null : stringField(input, "message")
  const result = await context.db.query<Row>("UPDATE public.provider_create_attempts SET stage=$5,operation=$6,remote_ids=$7::jsonb,message=$8,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 AND workspace_id=$2 AND created_by=$3 AND revision=$4 AND provider=$9 AND generation=$10 AND stage <> 'reviewed' RETURNING *", [uuidField(input, "id"), context.workspaceId, context.userId, input.revision, stage, operation, JSON.stringify(remoteIds), message, provider, generation])
  if (!result.rows[0]) conflict("This creation attempt changed. Reopen the form to reconcile its current outcome.")
  return toAttempt(result.rows[0])
} }

const acknowledge: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  const input = objectInput(value, ["id", "provider", "generation"])
  await guard(context, { provider: input.provider })
  const result = await context.db.query("UPDATE public.provider_create_attempts SET stage='reviewed',revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 AND workspace_id=$2 AND created_by=$3 AND (stage <> 'creating' OR updated_at < now()-interval '30 seconds') RETURNING id", [uuidField(input, "id"), context.workspaceId, context.userId])
  if (!result.rows[0]) conflict("The provider request is still being confirmed. Wait before reviewing and starting a new attempt.")
  return null
} }

const getUnconfirmedYouTube: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  objectInput(value, [])
  const result = await context.db.query<Row>(
    "SELECT * FROM public.provider_create_attempts WHERE workspace_id=$1 AND created_by=$2 AND provider='youtube' AND stage IN ('creating','unconfirmed') ORDER BY created_at DESC LIMIT 1",
    [context.workspaceId, context.userId],
  )
  return result.rows[0] ? toAttempt(result.rows[0]) : null
} }

export const providerCreateAttemptOperations = { beginProviderCreateAttempt: begin, checkpointProviderCreateAttempt: checkpoint, acknowledgeProviderCreateAttempt: acknowledge, getUnconfirmedYouTubeCreateAttempt: getUnconfirmedYouTube }
