import { MocApiError } from "@moc/sdk/error"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { randomId } from "@moc/utils/random-id"
import { CreatedRecordReviewError } from "@/utils/created-record-review-error"
import { broadcastAttempt, discardBroadcastAttempt } from "./broadcast-attempt"
import { buildBroadcastMutationRows, toBroadcastMutationItem } from "./broadcast-mutation-rows"
import { createBroadcastSlug } from "./broadcast-slug"
import { assertBroadcastWriteFits, broadcastMatchesInput, saveBroadcast } from "./broadcast-save"
import { uploadBroadcastCaptions, uploadBroadcastFiles } from "./broadcast-upload"
import type { CreateBroadcastParams } from "./broadcast-mutation-types"
import { fetchBroadcastById } from "./fetch-broadcasts"

export class BroadcastCreationPendingError extends Error {
  constructor(cause?: unknown) {
    super("The save could not be confirmed. Retry the previous save to complete or confirm this broadcast.", { cause })
    this.name = "BroadcastCreationPendingError"
  }

  get feedback(): { title: string } { return { title: "Broadcast save unconfirmed" } }
}

export async function createBroadcast(params: CreateBroadcastParams): Promise<Broadcast> {
  return createAttempt(params, true)
}

async function createAttempt(params: CreateBroadcastParams, canRefreshUploads: boolean): Promise<Broadcast> {
  params.signal?.throwIfAborted()
  const attempt = broadcastAttempt(params)
  const scope = attempt.scope
  const changedKind = scope !== undefined && scope.kind !== params.kind
  if (changedKind && !attempt.input) {
    if (attempt.saved) throw reviewCreatedBroadcast(attempt.saved)
    void discardBroadcastAttempt(attempt, scope)
    attempt.id = randomId()
    attempt.slug = undefined
    scope.kind = params.kind
  }

  const captionUploads = attempt.captionUploads ??= []
  const previous = attempt.input
  let input: Extract<NonNullable<typeof attempt.input>, { slug: string }>
  if (previous && "slug" in previous) {
    const rows = requestedRows()
    const matchesDraft = previous.kind === params.kind && previous.title === params.title && previous.description === params.description
      && rows.length === params.files.length && rows.length === previous.items.length
      && previous.items.every((item, index) => item.storagePath === rows[index].storagePath && item.captionsPath === rows[index].captionsPath)
    if (!matchesDraft) {
      const existing = attempt.saved ?? await fetchBroadcastById(previous.id, previous.workspaceId).catch(() => null)
      params.signal?.throwIfAborted()
      if (existing) {
        attempt.saved = existing
        throw reviewCreatedBroadcast(existing)
      }
      throw new BroadcastCreationPendingError()
    }
    input = previous
  } else {
    const draft = {
      id: attempt.id, workspaceId: params.workspaceId, title: params.title,
      description: params.description, kind: params.kind, slug: attempt.slug ??= createBroadcastSlug(params.title),
    }
    assertBroadcastWriteFits(draft, params.files.map(() => null), params.files.map((item) => Boolean(item.captionFile)))
    if (params.kind === "video") await uploadBroadcastCaptions(params.files, params.workspaceId, captionUploads, params.signal)
    await uploadBroadcastFiles({
      files: params.files, kind: params.kind, onStatusChange: params.onUploadStatusChange,
      workspaceId: params.workspaceId, signal: params.signal, cache: attempt.uploads,
    })
    params.signal?.throwIfAborted()
    input = { ...draft, items: requestedRows() }
    attempt.input = input
  }
  let saved: Broadcast
  try { saved = await saveBroadcast(input, params.signal) }
  catch (error) {
    params.signal?.throwIfAborted()
    if (error instanceof MocApiError && error.code === "upload_unavailable") {
      // Creation resolves its receipt before validating uploads. This reply proves there is no prior save.
      attempt.input = undefined
      if (canRefreshUploads) {
        attempt.uploads.length = 0
        captionUploads.length = 0
        return createAttempt(params, false)
      }
      throw error
    }
    if (error instanceof MocApiError && error.code === "creation_removed") throw error
    if (!previous && error instanceof MocApiError && error.status < 500 && error.status !== 408) {
      attempt.input = undefined
      throw error
    }
    throw new BroadcastCreationPendingError(error)
  }
  attempt.saved = saved
  params.signal?.throwIfAborted()
  if (previous && !broadcastMatchesInput(saved, input)) throw reviewCreatedBroadcast(saved)
  return saved

  function requestedRows() {
    const items = params.files.flatMap((requested) => {
      const media = attempt.uploads.find((upload) => upload.clientId === requested.clientId && upload.file === requested.file)
      const caption = captionUploads.find(({ file }) => file === requested.captionFile)
      if (!media || (requested.captionFile && !caption)) return []
      return [toBroadcastMutationItem(media, caption)]
    })
    return buildBroadcastMutationRows(items)
  }
}

function reviewCreatedBroadcast(saved: Broadcast): CreatedRecordReviewError {
  return new CreatedRecordReviewError("This broadcast was already created. Open it to review the saved details before making another change.", `/broadcasts?selected=${encodeURIComponent(saved.id)}`)
}
