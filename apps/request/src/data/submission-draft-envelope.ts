import { isRecord, isRequestFormData, isBookingFormData, isVenueBookingFormData } from './submission-draft-validation'
import { restoreBookingDraft, restoreRequestDraft } from './submission-draft-values'
import type { BookingFormData } from '../types/booking'
import type { RequestFormData } from '../types/request'
import type { VenueBookingFormData } from '../types/venue-booking'

export type SubmissionDraftKind = 'request' | 'booking' | 'venue'

type SubmissionDraftData = {
  request: RequestFormData
  booking: BookingFormData
  venue: VenueBookingFormData
}

export type SubmissionReceipt = { trackingCode: string; title?: string }

export type StoredSubmissionDraft<K extends SubmissionDraftKind> = {
  step: number
  data: SubmissionDraftData[K]
  submissionId?: string
  canReplay?: boolean
  recoveryReceipt?: SubmissionReceipt
}

const SUBMISSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function readSubmissionEnvelope(raw: string | null): { step: number; data: unknown; submissionId?: unknown; canReplay?: unknown; recoveryReceipt?: unknown } | null {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null
    if (isRecord(value) && typeof value.step === 'number' && Number.isInteger(value.step) && value.step >= 1 && 'data' in value) {
      return { step: value.step, data: value.data, submissionId: value.submissionId, canReplay: value.canReplay, recoveryReceipt: value.recoveryReceipt }
    }
  } catch { /* An invalid stored draft cannot be restored. */ }
  return null
}

export function parseSubmissionDraft<K extends SubmissionDraftKind>(kind: K, raw: string | null): StoredSubmissionDraft<K> | null
export function parseSubmissionDraft(kind: SubmissionDraftKind, raw: string | null): StoredSubmissionDraft<SubmissionDraftKind> | null {
  const envelope = readSubmissionEnvelope(raw)
  if (!envelope) return null
  const { step, data, submissionId, canReplay, recoveryReceipt } = envelope
  const identity = typeof submissionId === 'string' && SUBMISSION_ID.test(submissionId) ? { submissionId } : {}
  const receipt = identity.submissionId && isRecord(recoveryReceipt) && typeof recoveryReceipt.trackingCode === 'string' && recoveryReceipt.trackingCode
    ? { trackingCode: recoveryReceipt.trackingCode, ...(typeof recoveryReceipt.title === 'string' ? { title: recoveryReceipt.title } : {}) }
    : undefined
  const metadata = { ...identity, ...(typeof canReplay === 'boolean' ? { canReplay } : {}), ...(receipt ? { recoveryReceipt: receipt } : {}) }
  if (kind === 'request' && isRequestFormData(data)) return { step: Math.min(step, 4), data: restoreRequestDraft(data), ...metadata }
  if (kind === 'booking' && isBookingFormData(data)) return { step: Math.min(step, 3), data: restoreBookingDraft(data), ...metadata }
  if (kind === 'venue' && isVenueBookingFormData(data)) return { step: Math.min(step, 2), data: { ...data, recurrence: data.recurrence ?? null }, ...metadata }
  return null
}
