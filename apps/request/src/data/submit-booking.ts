import { moc } from '@/lib/moc-client'
import { requireBrowserDateTimeInput } from '@moc/utils/browser-date-time'
import { workspaceId } from '@/lib/workspace'
import { normalizeEquipmentQuantities } from '@/features/requested-equipment'
import type { BookingFormData, SubmitBookingResult } from '@/types/booking'

export async function submitPublicBookingBatch(data: BookingFormData, submissionId: string): Promise<SubmitBookingResult> {
  const result = await moc.publicSubmissions.submitBooking(workspaceId, {
    title: data.title.trim(),
    bookedBy: data.bookedBy,
    checkedOutAt: requireBrowserDateTimeInput(data.checkedOutAt),
    expectedReturnAt: requireBrowserDateTimeInput(data.expectedReturnAt),
    requestedEquipment: data.requestedEquipment,
    requestedEquipmentQuantities: normalizeEquipmentQuantities(data.requestedEquipment, data.requestedEquipmentQuantities),
    otherEquipment: data.otherEquipment.trim() || null,
  }, submissionId)
  if (typeof result?.bookingId !== 'string' || typeof result.trackingCode !== 'string' || !result.trackingCode) {
    throw new Error('The booking receipt is unavailable.')
  }
  moc.publicSubmissions.notifyCreated('booking', result.bookingId, result.trackingCode)
  return { ...result, detailsChanged: result.detailsChanged === true }
}
