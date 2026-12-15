import type { ZoomConnection, ZoomMeeting, ZoomProviderMeeting, ZoomRecurrenceType } from '@moc/types/streams/zoom'
import { canonicalZoomRecurrence } from '@moc/utils/zoom-recurrence'
import { assertZoomMeetingDetail, hasCompleteZoomCreateDetails, zoomMeetingFields, zoomMeetingPersistenceFields, zoomMeetingReconciliationWarning } from '@moc/utils/zoom-meeting-fields'
import { getCurrentWorkspaceId } from './current-workspace'
import { moc } from '@/lib/moc-client'
import { zoomApiFetch, revokeZoomToken } from '@/lib/zoom-client'
import { fetchZoomConnection, fetchZoomMeetingById } from './fetch-zoom'
import { formatUtcIsoForZoomApi } from '@moc/utils/zoned-date-time'
import type { ProviderCreateAttempt } from '@moc/types/streams/provider-create-attempt'
import { createProviderCreateAttempt, prepareProviderCreateAttempt, checkpointProviderCreateAttempt, noteProviderCreateFailure, settleRejectedProviderCreateAttempt, providerCreateFingerprint, ProviderCreateOutcomeError } from './provider-create-attempt'
import { zoomCreateDraft } from './provider-create-draft'
import { reconcileUnconfirmedZoomCreate } from './find-unconfirmed-zoom-meeting'
import { notifyMeetingCreated, notifyMeetingUpdated } from './notify-event'
import type { NotifyDestination } from '@moc/types/streams'
import { providerRequestError, ProviderRequestError } from '@/lib/provider-request-error'
import { MocApiError } from '@moc/sdk'
import { queueZoomMeetingOperation } from './zoom-meeting-operation-queue'
import { assertNoProviderCreateIssues, zoomCreateIssues } from '@/utils/provider-create-validation'
import { assertEditableChanges, getEditableChanges } from '@/utils/editable-changes'

export { syncZoomMeetings } from './zoom-meeting-sync'
export type CreateMeetingParams = {
  requestId?: string
  createAttempt?: ProviderCreateAttempt
  signal?: AbortSignal
  originalMeeting?: ZoomMeeting
  topic: string
  description: string
  startTime: string
  duration: number
  timezone: string
  recurrenceType: ZoomRecurrenceType
  recurrenceInterval: number | null
  recurrenceDays: string | null
  waitingRoom: boolean
  muteOnEntry: boolean
  continuousChat: boolean
  notifyDestinations?: NotifyDestination[]
}
export type ZoomMeetingMutationResult = { meeting: ZoomMeeting; reconciliationWarning: string | null }
const MEETING_EDIT_FIELDS = ['topic', 'description', 'startTime', 'duration', 'timezone', 'recurrenceType', 'recurrenceInterval', 'recurrenceDays', 'waitingRoom', 'muteOnEntry', 'continuousChat'] as const satisfies readonly (keyof ZoomMeeting)[]

async function connectionForMutation(workspaceId: string): Promise<ZoomConnection> {
  const connection = await fetchZoomConnection(workspaceId)
  if (!connection) throw new Error('Zoom is not connected for this workspace')
  return connection
}
async function readCanonicalMeeting(id: number, workspaceId: string, generation: string): Promise<ZoomProviderMeeting> {
  const response = await zoomApiFetch(`/meetings/${id}`, { workspaceId, generation })
  if (!response.ok) throw await providerRequestError(response, 'Failed to load the Zoom meeting details')
  const meeting = await response.json() as ZoomProviderMeeting
  assertZoomMeetingDetail(meeting, id)
  return meeting
}
function persistenceUpdate(meeting: ZoomMeeting): Record<string, unknown> {
  const { zoom_meeting_id: providerId, ...values } = zoomMeetingPersistenceFields(meeting)
  void providerId
  return values
}
function withVerificationWarning(meeting: ZoomMeeting): ZoomMeeting {
  return { ...meeting, reconciliationWarning: zoomMeetingReconciliationWarning(meeting.providerDetailsVerified) }
}

async function meetingForCapturedConnection(meeting: ZoomMeeting, generation: string): Promise<ZoomMeeting> {
  if ((await fetchZoomConnection(meeting.workspaceId))?.generation !== generation) throw new ProviderRequestError('The Zoom connection changed. Refresh meetings and try again.', 'stale_connection', 409)
  return withVerificationWarning(meeting)
}

export async function createZoomMeeting(params: CreateMeetingParams, requestedWorkspaceId?: string): Promise<ZoomMeeting> {
  const workspaceId = requestedWorkspaceId ?? await getCurrentWorkspaceId()
  const attempt = params.createAttempt ?? createProviderCreateAttempt()
  // Check what can be checked here before anything is saved or sent. A half-created meeting must stay finishable.
  assertNoProviderCreateIssues(zoomCreateIssues(params), Object.keys(attempt.remoteIds).length ? ['startTime'] : [])
  return queueZoomMeetingOperation(workspaceId, () => createZoomMeetingWithinOperation({ ...params, createAttempt: attempt }, workspaceId))
}
async function createZoomMeetingWithinOperation(params: CreateMeetingParams, workspaceId: string): Promise<ZoomMeeting> {
  const session = await moc.auth.getSession()
  if (!session?.user) throw new Error('Not authenticated')
  const { generation } = await connectionForMutation(workspaceId)
  const recurrence = canonicalZoomRecurrence(params.recurrenceType, params.recurrenceInterval, params.recurrenceDays, params.startTime, params.timezone)
  const body = { topic: params.topic, type: recurrence.rule ? 8 : 2, start_time: formatUtcIsoForZoomApi(params.startTime, params.timezone), duration: params.duration, timezone: params.timezone, agenda: params.description,
    settings: { waiting_room: params.waitingRoom, mute_upon_entry: params.muteOnEntry, continuous_meeting_chat: { enable: params.continuousChat }, join_before_host: false }, ...(recurrence.rule ? { recurrence: recurrence.rule } : {}) }
  const attempt = params.createAttempt ?? createProviderCreateAttempt()
  // A teammate may have finished this saved creation from Streams while this form stayed open.
  const finished = attempt.revision > 0 && !['persisting', 'complete'].includes(attempt.stage) ? await fetchZoomMeetingById(attempt.localId, workspaceId).catch(() => undefined) : undefined
  if (finished) return meetingForCapturedConnection(finished, generation)
  const fingerprint = await providerCreateFingerprint({ body, requestId: params.requestId })
  await prepareProviderCreateAttempt(attempt, 'zoom', workspaceId, generation, fingerprint, params.notifyDestinations, zoomCreateDraft(params))
  const legacyDestinations = attempt.notifyDestinations == null ? params.notifyDestinations : undefined
  if (attempt.remoteIds.meetingId && ['persisting', 'complete'].includes(attempt.stage)) {
    let saved: ZoomMeeting | undefined
    try { saved = await fetchZoomMeetingById(attempt.localId, workspaceId) }
    catch { throw new ProviderCreateOutcomeError('The known Zoom meeting could not be confirmed locally. Retry to confirm it.', attempt) }
    if (saved) {
      if (String(saved.zoomMeetingId) !== attempt.remoteIds.meetingId) throw new ProviderCreateOutcomeError('The saved meeting identity differs from this creation. Review it before continuing.', attempt)
      await checkpointProviderCreateAttempt(attempt, { stage: 'complete', operation: null, message: null })
      void notifyMeetingCreated(saved.id, legacyDestinations)
      return meetingForCapturedConnection(saved, generation)
    }
  }
  if (attempt.remoteIds.meetingId && !Number.isSafeInteger(Number(attempt.remoteIds.meetingId))) throw new ProviderCreateOutcomeError('This creation has an invalid stored Zoom identity. Dismiss it and create the meeting again.', attempt)
  const adopted = await reconcileUnconfirmedZoomCreate(attempt, params.topic)
  if (adopted) return meetingForCapturedConnection(adopted, generation)
  let provider: ZoomProviderMeeting = { id: Number(attempt.remoteIds.meetingId) }
  if (!attempt.remoteIds.meetingId) {
    await checkpointProviderCreateAttempt(attempt, { stage: 'creating', operation: 'meeting', message: null })
    try {
      const response = await zoomApiFetch('/users/me/meetings', { workspaceId, generation, method: 'POST', body: JSON.stringify(body) })
      if (!response.ok) throw await providerRequestError(response, 'Failed to create Zoom meeting')
      provider = await response.json() as ZoomProviderMeeting
      if (!Number.isSafeInteger(provider.id)) throw new Error('Zoom did not return the created meeting identity')
    } catch (error) {
      if (error instanceof ProviderRequestError && ['invalid_request', 'forbidden', 'provider_forbidden', 'not_connected', 'reauth_required', 'misconfigured'].includes(error.code ?? '') && error.status !== 200) {
        // Zoom refused it: the creation stays saved and ready for Retry.
        await settleRejectedProviderCreateAttempt(attempt, error.message).catch(() => undefined)
        throw error
      }
      const message = "Zoom didn't respond. Retry checks Zoom before creating it again."
      await checkpointProviderCreateAttempt(attempt, { stage: 'unconfirmed', operation: 'meeting', message }).catch(() => undefined)
      throw new ProviderCreateOutcomeError(message, attempt)
    }
    attempt.remoteIds.meetingId = String(provider.id)
    try { await checkpointProviderCreateAttempt(attempt, { stage: 'remote', operation: null, remoteIds: { ...attempt.remoteIds }, message: null }) }
    catch { throw new ProviderCreateOutcomeError('Zoom created the meeting, but the save did not finish. Retry to finish it.', attempt) }
  }
  let verified = hasCompleteZoomCreateDetails(provider)
  if (!verified) {
    try { provider = await readCanonicalMeeting(provider.id, workspaceId, generation); verified = hasCompleteZoomCreateDetails(provider) }
    catch (error) {
      if (error instanceof ProviderRequestError && (error.isMissingUpstream || error.code === 'stale_connection')) throw new ProviderCreateOutcomeError('The known Zoom meeting is no longer available under this connection. Dismiss this creation and create the meeting again.', attempt)
    }
  }
  const timestamp = new Date().toISOString()
  const fallback: ZoomMeeting = { id: attempt.localId, workspaceId, requestId: params.requestId ?? null, zoomMeetingId: provider.id, topic: params.topic, description: params.description, meetingType: recurrence.rule ? 'recurring_fixed' : 'scheduled', startTime: params.startTime, duration: params.duration, timezone: params.timezone, joinUrl: null, password: null,
    recurrenceType: recurrence.recurrenceType, recurrenceInterval: recurrence.recurrenceInterval, recurrenceDays: recurrence.recurrenceDays, recurrenceRule: recurrence.rule, providerOccurrences: null, waitingRoom: params.waitingRoom, muteOnEntry: params.muteOnEntry, continuousChat: params.continuousChat, createdBy: session.user.id, createdAt: timestamp, updatedAt: timestamp, providerDetailsVerified: verified }
  const meeting = withVerificationWarning({ ...fallback, ...zoomMeetingFields(provider, fallback), providerDetailsVerified: verified })
  const record = { id: attempt.localId, workspace_id: workspaceId, request_id: meeting.requestId, ...zoomMeetingPersistenceFields(meeting) }
  await checkpointProviderCreateAttempt(attempt, { stage: 'persisting', operation: null })
  try { await moc.streams.insertZoomMeeting(record, workspaceId, generation) }
  catch (error) {
    let persisted: ZoomMeeting | undefined
    let readConfirmed = false
    try { persisted = await fetchZoomMeetingById(attempt.localId, workspaceId); readConfirmed = true } catch { /* Absence is not established by a failed read. */ }
    if (persisted) {
      await checkpointProviderCreateAttempt(attempt, { stage: 'complete', operation: null, message: null })
      void notifyMeetingCreated(persisted.id, legacyDestinations)
      return meetingForCapturedConnection(persisted, generation)
    }
    const rejected = error instanceof MocApiError && error.status >= 400 && error.status < 500 && ![408, 409, 429].includes(error.status)
    if (readConfirmed && rejected) {
      const cleanup = await zoomApiFetch(`/meetings/${provider.id}`, { workspaceId, generation, method: 'DELETE' })
      const removed = cleanup.ok || cleanup.status === 204 || (await providerRequestError(cleanup, 'Could not confirm Zoom cleanup')).isMissingUpstream
      if (removed) {
        await checkpointProviderCreateAttempt(attempt, { stage: 'ready', operation: null, remoteIds: {}, message: error.message })
        throw error
      }
    }
    const message = 'Zoom created this meeting, but the save did not finish. Retry to save the same meeting.'
    await noteProviderCreateFailure(attempt, message)
    throw new ProviderCreateOutcomeError(message, attempt)
  }
  const saved = await fetchZoomMeetingById(attempt.localId, workspaceId).catch(() => undefined) ?? meeting
  await checkpointProviderCreateAttempt(attempt, { stage: 'complete', operation: null, message: null }).catch(() => undefined)
  // The insert queues delivery; an immediate dispatch must not hold up the saved result.
  void notifyMeetingCreated(saved.id, legacyDestinations)
  return meetingForCapturedConnection(saved, generation)
}

export async function updateZoomMeeting(original: ZoomMeeting, values: Partial<CreateMeetingParams>): Promise<ZoomMeetingMutationResult> {
  return queueZoomMeetingOperation(original.workspaceId, () => updateZoomMeetingWithinOperation(original, values))
}
async function updateZoomMeetingWithinOperation(original: ZoomMeeting, values: Partial<CreateMeetingParams>): Promise<ZoomMeetingMutationResult> {
  const submitted = { ...values }
  if (submitted.startTime && original.startTime && Date.parse(submitted.startTime) === Date.parse(original.startTime)) submitted.startTime = original.startTime
  const changes = getEditableChanges<ZoomMeeting>(original, submitted, MEETING_EDIT_FIELDS)
  const latest = await fetchZoomMeetingById(original.id, original.workspaceId)
  if (!latest) throw new Error('This meeting is no longer available. Refresh meetings before updating.')
  assertEditableChanges(original, changes, latest)
  const connection = await connectionForMutation(original.workspaceId)
  const generation = connection.generation
  const provider = await readCanonicalMeeting(latest.zoomMeetingId, latest.workspaceId, generation)
  const current = { ...latest, ...zoomMeetingFields(provider, latest) }
  assertEditableChanges(original, changes, current)
  let meeting = { ...current, ...changes }
  const body: Record<string, unknown> = {}
  if ('topic' in changes) body.topic = meeting.topic
  if ('description' in changes) body.agenda = meeting.description
  if ('duration' in changes) body.duration = meeting.duration
  if ('startTime' in changes || 'timezone' in changes) {
    body.start_time = meeting.startTime ? formatUtcIsoForZoomApi(meeting.startTime, meeting.timezone) : null
    body.timezone = meeting.timezone
  }
  const settings: Record<string, unknown> = {}
  if ('waitingRoom' in changes) settings.waiting_room = meeting.waitingRoom
  if ('muteOnEntry' in changes) settings.mute_upon_entry = meeting.muteOnEntry
  if ('continuousChat' in changes) settings.continuous_meeting_chat = { enable: meeting.continuousChat }
  if (Object.keys(settings).length) body.settings = settings
  if ('recurrenceType' in changes || 'recurrenceInterval' in changes || 'recurrenceDays' in changes) {
    const typeChanged = changes.recurrenceType !== undefined && changes.recurrenceType !== latest.recurrenceType
    const days = typeChanged && !Object.hasOwn(changes, 'recurrenceDays') ? null : meeting.recurrenceDays
    const normalized = canonicalZoomRecurrence(meeting.recurrenceType, meeting.recurrenceInterval, days, meeting.startTime ?? '', meeting.timezone, provider.recurrence)
    meeting = { ...meeting, recurrenceType: normalized.recurrenceType, recurrenceInterval: normalized.recurrenceInterval, recurrenceDays: normalized.recurrenceDays, recurrenceRule: normalized.rule, providerOccurrences: null, meetingType: normalized.rule ? 'recurring_fixed' : 'scheduled' }
    body.type = normalized.rule ? 8 : 2
    if (normalized.rule) body.recurrence = normalized.rule
  }
  if (!Object.keys(body).length) return { meeting: await meetingForCapturedConnection(latest, generation), reconciliationWarning: zoomMeetingReconciliationWarning(latest.providerDetailsVerified) }
  const response = await zoomApiFetch(`/meetings/${meeting.zoomMeetingId}`, { workspaceId: meeting.workspaceId, generation, method: 'PATCH', body: JSON.stringify(body) })
  if (!response.ok) throw await providerRequestError(response, 'Failed to update Zoom meeting')
  try {
    const detail = await readCanonicalMeeting(meeting.zoomMeetingId, meeting.workspaceId, generation)
    meeting = { ...meeting, ...zoomMeetingFields(detail, meeting), providerDetailsVerified: hasCompleteZoomCreateDetails(detail) }
  } catch (error) {
    if (error instanceof ProviderRequestError && error.code === 'stale_connection') throw error
    meeting = { ...meeting, providerDetailsVerified: false }
  }
  const localValues = persistenceUpdate(meeting)
  try { await moc.streams.updateZoomMeeting(meeting.id, localValues, meeting.workspaceId, latest.updatedAt, generation) }
  catch (error) {
    if (error instanceof MocApiError && error.code === 'stale_connection') throw error
    try {
      if (error instanceof MocApiError && error.status === 409) throw error
      await moc.streams.updateZoomMeeting(meeting.id, localValues, meeting.workspaceId, latest.updatedAt, generation)
    } catch { return { meeting: await meetingForCapturedConnection(meeting, generation), reconciliationWarning: 'Zoom was updated, but the local record could not be saved. Refresh meetings later to reconcile the change.' } }
  }
  const saved = await fetchZoomMeetingById(meeting.id, meeting.workspaceId).catch(() => undefined) ?? meeting
  await notifyMeetingUpdated(saved.id)
  return { meeting: await meetingForCapturedConnection(saved, generation), reconciliationWarning: zoomMeetingReconciliationWarning(saved.providerDetailsVerified) }
}

export async function deleteZoomMeeting(meeting: ZoomMeeting): Promise<void> {
  return queueZoomMeetingOperation(meeting.workspaceId, () => deleteZoomMeetingWithinOperation(meeting))
}

async function deleteZoomMeetingWithinOperation(meeting: ZoomMeeting): Promise<void> {
  // Delete remote first: a failure here just throws, leaving the local row
  // intact. If we deleted locally first and the remote call failed, a rollback
  // could itself fail and leave the two systems permanently out of sync.
  const connection = await connectionForMutation(meeting.workspaceId)
  const response = await zoomApiFetch(`/meetings/${meeting.zoomMeetingId}`, {
    workspaceId: meeting.workspaceId, generation: connection.generation,
    method: "DELETE",
  })

  if (!response.ok && response.status !== 204 && response.status !== 404) {
    throw await providerRequestError(response, "Failed to delete Zoom meeting")
  }

  await moc.streams.deleteZoomMeeting(meeting.id, meeting.workspaceId, connection.generation)
}

export async function deleteLocalZoomMeetingRecord(id: string): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId()
  return queueZoomMeetingOperation(workspaceId, () => deleteLocalZoomMeetingRecordWithinOperation(id, workspaceId))
}

async function deleteLocalZoomMeetingRecordWithinOperation(id: string, workspaceId: string): Promise<void> {
  const connection = await fetchZoomConnection(workspaceId)
  await moc.streams.deleteZoomMeeting(id, workspaceId, connection?.generation)
}

export async function disconnectZoom(): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId()
  await queueZoomMeetingOperation(workspaceId, () => revokeZoomToken(workspaceId))
}
