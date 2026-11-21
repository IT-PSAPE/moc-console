import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import { useCallback } from "react"
import { updateTrackedBooking } from "@/data/tracking-submissions"
import { getBookingEquipmentErrors, getBookingSchedule, getBookingStepErrors } from "@/features/public-flow-validation"
import { setEquipmentQuantity } from "@/features/requested-equipment"
import { toBookingEditData } from "@/features/tracking-submission"
import { useStepValidation } from "@/features/hooks/use-step-validation"
import { useTrackingEditor } from "@/features/hooks/use-tracking-editor"
import { bookingConflictFields, getTrackingConflictFeedback } from "@/features/tracking-conflict-fields"
import type { BookingFormData } from "@/types/booking"
import type { TrackingBookingResult, TrackingResult } from "@/types/tracking"

const dateTimeFieldGroups: readonly (readonly (keyof BookingFormData)[])[] = [['checkedOutAt', 'checkedOutAtParts'], ['expectedReturnAt', 'expectedReturnAtParts'], ['requestedEquipment', 'requestedEquipmentQuantities']]

function requiresEquipmentIntent(booking: TrackingBookingResult): boolean {
  return booking.items.length === 0 || booking.requestedEquipment.length > 0 || Boolean(booking.otherEquipment.trim())
}

export function useTrackingBookingEditor(result: TrackingBookingResult, onSaved: (submission: TrackingResult) => void, onRefreshed: (submission: TrackingResult) => void) {
  const validation = useStepValidation()
  const { validate: validateFields, clearError } = validation.actions
  const validate = useCallback((data: BookingFormData, original: TrackingBookingResult): boolean =>
    validateFields({ ...getBookingStepErrors(1, data, undefined, original), ...getBookingEquipmentErrors(data, requiresEquipmentIntent(original)) }),
  [validateFields])
  const editor = useTrackingEditor({ result, toData: toBookingEditData, update: updateTrackedBooking, validate, onSaved, onRefreshed, fieldGroups: dateTimeFieldGroups })
  const { setData } = editor.actions

  const setField = useCallback((field: keyof BookingFormData, value: string) => {
    setData((current) => ({ ...current, [field]: value }))
    if (field === 'checkedOutAt') {
      clearError('checkout-date')
      clearError('checkout-time')
      clearError('expected-return-date')
    }
    if (field === 'expectedReturnAt') {
      clearError('expected-return-date')
      clearError('expected-return-time')
    }
  }, [clearError, setData])

  const changeEquipmentQuantity = useCallback((label: string, quantity: number) => {
    setData((current) => setEquipmentQuantity(current, label, quantity))
    clearError('booking-equipment')
  }, [clearError, setData])

  const setCheckedOutAtParts = useCallback((value: DateTimeFieldsDraftValue) => {
    setData((current) => ({ ...current, checkedOutAtParts: value.date && value.time ? undefined : value }))
  }, [setData])

  const setExpectedReturnAtParts = useCallback((value: DateTimeFieldsDraftValue) => {
    setData((current) => ({ ...current, expectedReturnAtParts: value.date && value.time ? undefined : value }))
  }, [setData])

  return {
    state: {
      ...editor.state, conflictFeedback: getTrackingConflictFeedback(editor, bookingConflictFields), validationErrors: validation.state.errors,
      orderError: getBookingSchedule(editor.state.data, editor.state.original).orderError,
      equipmentRequired: requiresEquipmentIntent(editor.state.original),
    },
    actions: { ...editor.actions, setField, setExpectedReturnAtParts, setCheckedOutAtParts, changeEquipmentQuantity },
  }
}
