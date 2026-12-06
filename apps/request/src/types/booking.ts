import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import type { RequestedEquipmentQuantities } from '@moc/types/equipment'

export type BookingStatus = 'booked' | 'checked_out' | 'returned' | 'archived'

export type BookingFormData = {
  title: string
  requestedEquipment: string[]
  requestedEquipmentQuantities: RequestedEquipmentQuantities
  otherEquipment: string
  bookedBy: string
  checkedOutAt: string
  checkedOutAtParts?: DateTimeFieldsDraftValue
  expectedReturnAt: string
  expectedReturnAtParts?: DateTimeFieldsDraftValue
}

export type SubmitBookingResult = {
  bookingId: string
  trackingCode: string
  title: string
  detailsChanged: boolean
}

// Booking items carry no lifecycle of their own — status / returned_at
// live on the parent booking. The tracking lookup returns just enough
// to render the equipment list inside the booking.
export type TrackingBookingItem = {
  id: string
  equipmentId: string
  equipmentName: string
  equipmentCategory: string
}
