import type { ProviderCreateAttempt, ProviderCreateStage } from "@moc/types/streams/provider-create-attempt"
import type { NotifyDestination } from "@moc/types/streams"
import { moc } from "@/lib/moc-client"
import { randomId } from "@moc/utils/random-id"
import { CreatedRecordReviewError } from "@/utils/created-record-review-error"

export type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"

export function createProviderCreateAttempt(): ProviderCreateAttempt {
  return { id: randomId(), localId: randomId(), provider: null, workspaceId: null, generation: null, fingerprint: null, notifyDestinations: null, stage: "ready", operation: null, remoteIds: {}, message: null, revision: 0 }
}

export class ProviderCreateOutcomeError extends CreatedRecordReviewError {
  readonly attempt: ProviderCreateAttempt
  readonly retryable: boolean
  readonly reviewTitle: string

  constructor(message: string, attempt: ProviderCreateAttempt, retryable = attempt.stage === "persisting" || attempt.stage === "remote") {
    super(message, "/streams")
    this.name = "ProviderCreateOutcomeError"
    this.attempt = attempt
    this.retryable = retryable
    this.reviewTitle = retryable ? "Creation needs confirmation" : "Review the provider outcome"
    if (!retryable && attempt.provider === "youtube" && attempt.stage === "unconfirmed") {
      this.reviewTitle = attempt.remoteIds.broadcastId ? "Check your broadcast setup" : "Check YouTube for your broadcast"
    }
  }

  async resetAfterReview(): Promise<void> {
    await acknowledgeProviderCreateAttempt(this.attempt)
    Object.assign(this.attempt, createProviderCreateAttempt())
  }
}

function normalized(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalized)
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, normalized(item)]))
  return value
}

async function digestFingerprint(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export async function providerCreateFingerprint(value: unknown): Promise<string> {
  return digestFingerprint(new TextEncoder().encode(JSON.stringify(normalized(value))))
}

export async function providerCreateBlobFingerprint(blob: Blob): Promise<string> {
  return digestFingerprint(await blob.arrayBuffer())
}

export async function prepareProviderCreateAttempt(attempt: ProviderCreateAttempt, provider: "youtube" | "zoom", workspaceId: string, generation: string, fingerprint: string, notifyDestinations: NotifyDestination[] = [], legacyFingerprint?: string): Promise<void> {
  const known = { id: attempt.id, remoteIds: { ...attempt.remoteIds } }
  const stored = await moc.streams.beginProviderCreateAttempt({ id: attempt.id, localId: attempt.localId, provider, generation, fingerprint, notifyDestinations }, workspaceId)
  Object.assign(attempt, stored)
  const matchesLegacy = stored.notifyDestinations == null && stored.fingerprint === legacyFingerprint
  if (stored.generation !== generation || (stored.fingerprint !== fingerprint && !matchesLegacy)) throw new ProviderCreateOutcomeError("An earlier creation is awaiting review. Review its provider outcome before starting a different creation.", attempt, false)
  if (known.id === stored.id && Object.keys(known.remoteIds).some((key) => !stored.remoteIds[key as keyof typeof stored.remoteIds])) {
    await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, remoteIds: { ...stored.remoteIds, ...known.remoteIds } })
  }
  if (attempt.stage === "creating" || attempt.stage === "unconfirmed") throw new ProviderCreateOutcomeError(attempt.message ?? "The provider may have accepted the earlier request. Review Streams and the provider before starting another creation.", attempt, false)
}

export async function checkpointProviderCreateAttempt(attempt: ProviderCreateAttempt, change: { stage: ProviderCreateStage; operation?: string | null; remoteIds?: ProviderCreateAttempt["remoteIds"]; message?: string | null }): Promise<void> {
  Object.assign(attempt, change)
  if (!attempt.workspaceId || !attempt.provider || !attempt.generation) throw new Error("Creation attempt is not prepared")
  const stored = await moc.streams.checkpointProviderCreateAttempt({ id: attempt.id, provider: attempt.provider, generation: attempt.generation, revision: attempt.revision, stage: attempt.stage, operation: attempt.operation, remoteIds: attempt.remoteIds, message: attempt.message }, attempt.workspaceId)
  Object.assign(attempt, stored)
}

export async function acknowledgeProviderCreateAttempt(attempt: ProviderCreateAttempt): Promise<void> {
  if (!attempt.workspaceId || !attempt.provider) return
  await moc.streams.acknowledgeProviderCreateAttempt(attempt.id, attempt.provider, attempt.workspaceId)
}
