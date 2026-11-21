import { PublicSubmissionApiError, type PublicSubmissionErrorCode } from "@moc/sdk"
import { moc } from "@/lib/moc-client"
import { queryClient } from "@/lib/query-client"
import { workspaceId } from "@/lib/workspace"
import { normalizeEquipmentQuantities } from "@/features/requested-equipment"
import { requireBrowserDateTimeInput } from "@moc/utils/browser-date-time"
import type { BookingFormData } from "@/types/booking"
import type { RequestFormData } from "@/types/request"
import type { TrackingResult, TrackingVenueBookingResult } from "@/types/tracking"
import type { VenueBookingFormData } from "@/types/venue-booking"

export class TrackingSubmissionError extends Error {
  readonly status: number
  readonly code: PublicSubmissionErrorCode | null

  constructor(message: string, status: number, code: PublicSubmissionErrorCode | null = null) {
    super(message)
    this.name = "TrackingSubmissionError"
    this.status = status
    this.code = code
  }
}

async function retainTrackingError<T>(operation: Promise<T>): Promise<T> {
  try {
    return await operation
  } catch (error) {
    if (error instanceof PublicSubmissionApiError) throw new TrackingSubmissionError(error.message, error.status, error.code)
    throw error
  }
}

export async function lookupTrackingCode(code: string): Promise<TrackingResult | null> {
  return retainTrackingError(moc.publicSubmissions.lookupTracking<TrackingResult>(code))
}

export async function updateTrackedRequest(result: Extract<TrackingResult, { type: "request" }>, data: RequestFormData): Promise<TrackingResult> {
  return retainTrackingError(moc.publicSubmissions.updateTracking<TrackingResult>({
    trackingCode: result.trackingCode,
    type: result.type,
    updatedAt: result.updatedAt,
    data: {
      title: data.title, requestedBy: data.requestedBy, category: data.category,
      who: data.who, what: data.what, whenText: data.whenText, whereText: data.whereText,
      why: data.why, how: data.how,
      dueDate: requireBrowserDateTimeInput(data.dueDate, result.dueDate),
      flow: data.flow.trim(),
    },
  }))
}

export async function updateTrackedBooking(result: Extract<TrackingResult, { type: "booking" }>, data: BookingFormData): Promise<TrackingResult> {
  return retainTrackingError(moc.publicSubmissions.updateTracking<TrackingResult>({
    trackingCode: result.trackingCode,
    type: result.type,
    updatedAt: result.updatedAt,
    data: {
      title: data.title,
      bookedBy: data.bookedBy,
      checkedOutAt: requireBrowserDateTimeInput(data.checkedOutAt, result.checkedOutAt),
      expectedReturnAt: requireBrowserDateTimeInput(data.expectedReturnAt, result.expectedReturnAt),
      requestedEquipment: data.requestedEquipment,
      requestedEquipmentQuantities: normalizeEquipmentQuantities(data.requestedEquipment, data.requestedEquipmentQuantities),
      otherEquipment: data.otherEquipment.trim(),
    },
  }))
}

export async function updateTrackedVenueBooking(result: TrackingVenueBookingResult, data: VenueBookingFormData): Promise<TrackingResult> {
  const updated = await retainTrackingError(moc.publicSubmissions.updateTracking<TrackingResult>({
    trackingCode: result.trackingCode,
    type: result.type,
    updatedAt: result.updatedAt,
    data: {
      requestedBy: data.requestedBy,
      venueId: data.venueId,
      eventId: data.eventId === "other" ? null : data.eventId,
      eventOther: data.eventId === "other" ? data.eventOther.trim() : null,
      slotStarts: data.slotStarts,
      recurrence: data.recurrence,
    },
  }))
  await queryClient.invalidateQueries({ queryKey: ["public", workspaceId, "venue-availability"] })
  return updated
}

export async function deleteTrackedSubmission(result: TrackingResult): Promise<void> {
  await retainTrackingError(moc.publicSubmissions.deleteTracking({
    trackingCode: result.trackingCode,
    type: result.type,
    updatedAt: result.updatedAt,
  }))
  if (result.type === "venue_booking") {
    await queryClient.invalidateQueries({ queryKey: ["public", workspaceId, "venue-availability"] })
  }
}
