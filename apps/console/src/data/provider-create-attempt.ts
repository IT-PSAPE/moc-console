import type { ProviderCreateAttempt, ProviderCreateStage } from "@moc/types/streams/provider-create-attempt"
import type { NotifyDestination } from "@moc/types/streams"
import { moc } from "@/lib/moc-client"
import { randomId } from "@moc/utils/random-id"

export type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"

export function createProviderCreateAttempt(): ProviderCreateAttempt {
  return { id: randomId(), localId: randomId(), provider: null, workspaceId: null, generation: null, fingerprint: null, notifyDestinations: null, stage: "ready", operation: null, remoteIds: {}, message: null, revision: 0, draft: null, createdBy: null, createdByName: null, createdAt: null, updatedAt: null }
}

/** A creation that is saved but not finished; the attempt says where it stopped. */
export class ProviderCreateOutcomeError extends Error {
  readonly attempt: ProviderCreateAttempt

  constructor(message: string, attempt: ProviderCreateAttempt) {
    super(message)
    this.name = "ProviderCreateOutcomeError"
    this.attempt = attempt
  }
}

function normalized(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalized)
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, normalized(item)]))
  return value
}

export async function providerCreateFingerprint(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(normalized(value))))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

function beginAttempt(attempt: ProviderCreateAttempt, provider: "youtube" | "zoom", workspaceId: string, generation: string, fingerprint: string, notifyDestinations: NotifyDestination[], draft: Record<string, unknown> | null): Promise<ProviderCreateAttempt> {
  return moc.streams.beginProviderCreateAttempt({ id: attempt.id, localId: attempt.localId, provider, generation, fingerprint, notifyDestinations, draft }, workspaceId)
}

/** Saves the form values before any provider call, or resumes the saved creation with this id. */
export async function prepareProviderCreateAttempt(attempt: ProviderCreateAttempt, provider: "youtube" | "zoom", workspaceId: string, generation: string, fingerprint: string, notifyDestinations: NotifyDestination[] = [], draft: Record<string, unknown> | null = null): Promise<void> {
  const known = { id: attempt.id, remoteIds: { ...attempt.remoteIds } }
  let stored = await beginAttempt(attempt, provider, workspaceId, generation, fingerprint, notifyDestinations, draft)
  if (stored.stage === "reviewed" || stored.generation !== generation || stored.fingerprint !== fingerprint) {
    // The form changed after an earlier try. A creation the provider never saw is dropped; any other stays saved for Retry.
    if (stored.stage !== "reviewed" && stored.stage !== "unconfirmed" && Object.keys(stored.remoteIds).length === 0) await acknowledgeProviderCreateAttempt(stored).catch(() => undefined)
    Object.assign(attempt, createProviderCreateAttempt())
    stored = await beginAttempt(attempt, provider, workspaceId, generation, fingerprint, notifyDestinations, draft)
  }
  Object.assign(attempt, stored)
  // Ids this page knows but the save missed are restored; a refused creation's released ids stay released.
  if (known.id === stored.id && stored.stage !== "ready" && Object.keys(known.remoteIds).some((key) => !stored.remoteIds[key as keyof typeof stored.remoteIds])) {
    await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, remoteIds: { ...stored.remoteIds, ...known.remoteIds } })
  }
  if (attempt.stage === "creating") throw new ProviderCreateOutcomeError("This creation is already in progress. Try again in a minute.", attempt)
}

export async function checkpointProviderCreateAttempt(attempt: ProviderCreateAttempt, change: { stage: ProviderCreateStage; operation?: string | null; remoteIds?: ProviderCreateAttempt["remoteIds"]; message?: string | null }): Promise<void> {
  Object.assign(attempt, change)
  if (!attempt.workspaceId || !attempt.provider || !attempt.generation) throw new Error("Creation attempt is not prepared")
  const stored = await moc.streams.checkpointProviderCreateAttempt({ id: attempt.id, provider: attempt.provider, generation: attempt.generation, revision: attempt.revision, stage: attempt.stage, operation: attempt.operation, remoteIds: attempt.remoteIds, message: attempt.message }, attempt.workspaceId)
  Object.assign(attempt, stored)
}

/** Records why a saved creation stopped without moving it, so the team sees the reason. */
export async function noteProviderCreateFailure(attempt: ProviderCreateAttempt, message: string): Promise<void> {
  await checkpointProviderCreateAttempt(attempt, { stage: attempt.stage === "creating" ? "unconfirmed" : attempt.stage, message }).catch(() => undefined)
}

/** Keeps a creation the provider refused saved and retryable: no provider ids, with the reason. */
export async function settleRejectedProviderCreateAttempt(attempt: ProviderCreateAttempt, message: string): Promise<void> {
  if (attempt.stage === "creating") await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, message })
  await checkpointProviderCreateAttempt(attempt, { stage: "ready", operation: null, remoteIds: {}, message })
}

export async function acknowledgeProviderCreateAttempt(attempt: ProviderCreateAttempt): Promise<void> {
  if (!attempt.workspaceId || !attempt.provider) return
  await moc.streams.acknowledgeProviderCreateAttempt(attempt.id, attempt.provider, attempt.workspaceId)
}
