import type { ProviderCreateAttempt, ProviderCreateStage } from "@moc/types/streams/provider-create-attempt"
import { assertIntegrationGeneration, captureIntegrationGeneration } from "@moc/backend/integrations/connection-generation"
import type { PlatformContext, PlatformOperation } from "./context.js"
import { objectInput, PlatformInputError, stringField, uuidField } from "./input.js"
import { DestinationInputError, parseNotificationDestinations } from "../notifications/destination-input.js"

type Row = { id: string; local_id: string; workspace_id: string; created_by: string; provider: "youtube" | "zoom"; generation: string; fingerprint: string; notify_destinations: ProviderCreateAttempt["notifyDestinations"]; stage: ProviderCreateStage; operation: string | null; remote_ids: ProviderCreateAttempt["remoteIds"]; message: string | null; revision: number; draft: Record<string, unknown> | null; created_at: Date | string; updated_at: Date | string; created_by_name?: string | null }
const MAX_DRAFT_LENGTH = 60_000
const RESUMABLE_STAGES = ["ready", "remote", "unconfirmed"]

function conflict(message: string): never { throw Object.assign(new Error(message), { status: 409, code: "conflict" }) }
function toAttempt(row: Row): ProviderCreateAttempt {
  return { id: row.id, localId: row.local_id, workspaceId: row.workspace_id, provider: row.provider, generation: row.generation, fingerprint: row.fingerprint, notifyDestinations: row.notify_destinations, stage: row.stage, operation: row.operation, remoteIds: row.remote_ids, message: row.message, revision: row.revision, draft: row.draft, createdBy: row.created_by, createdByName: row.created_by_name ?? null, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() }
}

async function guard(context: PlatformContext, input: Record<string, unknown>): Promise<{ provider: "youtube" | "zoom"; generation: string }> {
  const provider = stringField(input, "provider")
  if (provider !== "youtube" && provider !== "zoom") throw new Error("Invalid provider")
  const generation = input.generation === undefined ? await captureIntegrationGeneration(provider, context.workspaceId, context.db) : uuidField(input, "generation")
  await assertIntegrationGeneration(provider, context.workspaceId, generation, context.db)
  return { provider, generation }
}

function draftField(input: Record<string, unknown>): Record<string, unknown> | null {
  if (input.draft == null) return null
  const draft = objectInput(input.draft)
  if (JSON.stringify(draft).length > MAX_DRAFT_LENGTH) throw new PlatformInputError("Invalid draft")
  return draft
}

function destinationsField(input: Record<string, unknown>): ProviderCreateAttempt["notifyDestinations"] {
  if (input.notifyDestinations === undefined) return null
  try { return parseNotificationDestinations(input.notifyDestinations) ?? [] }
  catch (error) {
    if (error instanceof DestinationInputError) throw new PlatformInputError(error.message)
    throw error
  }
}

/** Returns the saved creation for this id, so any creator can resume it, or saves a new one before the provider call. */
const begin: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  const input = objectInput(value, ["id", "localId", "provider", "generation", "fingerprint", "notifyDestinations", "draft"])
  const { provider, generation } = await guard(context, input)
  const id = uuidField(input, "id")
  const localId = uuidField(input, "localId")
  const fingerprint = stringField(input, "fingerprint")
  if (fingerprint.length > 128) throw new Error("Invalid fingerprint")
  const draft = draftField(input)
  // Two tabs or members opening the same creation must see one row, not a duplicate key error.
  await context.db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`${context.workspaceId}:${id}`])
  const existing = await context.db.query<Row & { idle: boolean }>("SELECT *, updated_at < clock_timestamp() - interval '2 minutes' AS idle FROM public.provider_create_attempts WHERE id=$1 AND workspace_id=$2 FOR UPDATE", [id, context.workspaceId])
  let current: Row | undefined = existing.rows[0]
  if (current) {
    if (current.provider !== provider) conflict("This creation belongs to another provider.")
    // A request that never reported back is retried as unconfirmed: the provider is checked before creating again.
    // updated_at keeps the time of the request, which bounds that provider lookup.
    if (current.stage === "creating" && existing.rows[0].idle) {
      current = (await context.db.query<Row>("UPDATE public.provider_create_attempts SET stage='unconfirmed',message=coalesce(message,$3),revision=revision+1 WHERE id=$1 AND workspace_id=$2 RETURNING *", [id, context.workspaceId, "The earlier request didn't finish."])).rows[0]
    }
    if (current.generation !== generation && Object.keys(current.remote_ids).length === 0 && RESUMABLE_STAGES.includes(current.stage)) {
      current = (await context.db.query<Row>("UPDATE public.provider_create_attempts SET generation=$3,revision=revision+1 WHERE id=$1 AND workspace_id=$2 RETURNING *", [id, context.workspaceId, generation])).rows[0]
    }
    return toAttempt(current)
  }
  const destinations = destinationsField(input)
  const inserted = await context.db.query<Row>(
    "INSERT INTO public.provider_create_attempts(id,local_id,workspace_id,created_by,provider,generation,fingerprint,notify_destinations,draft) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
    [id, localId, context.workspaceId, context.userId, provider, generation, fingerprint, destinations === null ? null : JSON.stringify(destinations), draft === null ? null : JSON.stringify(draft)],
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
  const result = await context.db.query<Row>("UPDATE public.provider_create_attempts SET stage=$4,operation=$5,remote_ids=$6::jsonb,message=$7,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 AND workspace_id=$2 AND revision=$3 AND provider=$8 AND generation=$9 AND stage <> 'reviewed' RETURNING *", [uuidField(input, "id"), context.workspaceId, input.revision, stage, operation, JSON.stringify(remoteIds), message, provider, generation])
  if (!result.rows[0]) conflict("Someone else updated this creation. Refresh and try again.")
  return toAttempt(result.rows[0])
} }

/** Dismisses an open creation, or closes a finished one. */
const acknowledge: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  const input = objectInput(value, ["id", "provider", "generation"])
  await guard(context, { provider: input.provider })
  const result = await context.db.query("UPDATE public.provider_create_attempts SET stage='reviewed',revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 AND workspace_id=$2 AND stage <> 'reviewed' AND (stage <> 'creating' OR updated_at < now()-interval '30 seconds') RETURNING id", [uuidField(input, "id"), context.workspaceId])
  if (!result.rows[0]) {
    const current = await context.db.query<{ stage: ProviderCreateStage }>("SELECT stage FROM public.provider_create_attempts WHERE id=$1 AND workspace_id=$2", [uuidField(input, "id"), context.workspaceId])
    if (current.rows[0]?.stage !== "reviewed") conflict("This creation is still in progress. Try again in a minute.")
  }
  return null
} }

const list: PlatformOperation = { permission: "can_create", run: async (context, value) => {
  objectInput(value, [])
  const result = await context.db.query<Row>(
    "SELECT attempt.*, nullif(trim(concat_ws(' ', person.name, person.surname)), '') AS created_by_name FROM public.provider_create_attempts AS attempt LEFT JOIN public.users AS person ON person.id = attempt.created_by WHERE attempt.workspace_id=$1 AND attempt.stage NOT IN ('complete','reviewed') ORDER BY attempt.created_at DESC LIMIT 100",
    [context.workspaceId],
  )
  return result.rows.map(toAttempt)
} }

export const providerCreateAttemptOperations = { beginProviderCreateAttempt: begin, checkpointProviderCreateAttempt: checkpoint, acknowledgeProviderCreateAttempt: acknowledge, listProviderCreateAttempts: list }
