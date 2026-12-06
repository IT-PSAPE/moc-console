import { useCallback, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { VENUE_EVENT_OTHER_ID } from "@moc/types/venues"
import { TrackingSubmissionError, updateTrackedVenueBooking } from "@/data/tracking-submissions"
import { getVenueBookingStepErrors } from "@/features/public-flow-validation"
import { toVenueEditData } from "@/features/tracking-submission"
import { useStepValidation } from "@/features/hooks/use-step-validation"
import { useTrackingEditor } from "@/features/hooks/use-tracking-editor"
import { getTrackingConflictFeedback, getVenueConflictFields } from "@/features/tracking-conflict-fields"
import { publicVenueAvailabilityQueryKey, useVenueAvailability } from "@/features/hooks/use-venue-availability"
import { getSelectableVenueSlotIds, matchesVenueSchedule } from "@/features/venue-slots"
import { formatCalendarDateKey } from "@/lib/utils"
import { reduceVenueRecurrence, updateVenueRecurrenceForDate, type VenueRecurrenceAction } from "@/features/venue-recurrence"
import type { TrackingResult, TrackingVenueBookingResult } from "@/types/tracking"
import type { VenueBookingFormData, VenueBookingTextField } from "@/types/venue-booking"

const venueFieldGroups: readonly (readonly (keyof VenueBookingFormData)[])[] = [
  ['venueId', 'bookingDate', 'slotStarts', 'recurrence'], ['eventId', 'eventOther'],
]

type SlotRejection = { data: VenueBookingFormData; message: string }

export function useTrackingVenueEditor(result: TrackingVenueBookingResult, onSaved: (submission: TrackingResult) => void, onRefreshed: (submission: TrackingResult) => void) {
  const queryClient = useQueryClient()
  const [rejection, setRejection] = useState<SlotRejection | null>(null)
  const validation = useStepValidation()
  const { clearError, validate: showValidation } = validation.actions
  const validate = useCallback((data: VenueBookingFormData): boolean =>
    showValidation(getVenueBookingStepErrors(1, data)), [showValidation])
  const onFailure = useCallback((failure: unknown, attemptedData: VenueBookingFormData, currentData: VenueBookingFormData): boolean => {
    if (!(failure instanceof TrackingSubmissionError) || failure.code !== 'venue_slot_conflict') return false
    setRejection({ data: attemptedData, message: failure.message })
    void queryClient.invalidateQueries({ queryKey: publicVenueAvailabilityQueryKey(attemptedData.venueId, attemptedData.bookingDate), exact: true })
    if (matchesVenueSchedule(attemptedData, currentData)) showValidation({ 'venue-slots': failure.message })
    return true
  }, [queryClient, showValidation])
  const editor = useTrackingEditor({ result, toData: toVenueEditData, update: updateTrackedVenueBooking, validate, onSaved, onRefreshed, fieldGroups: venueFieldGroups, onFailure })
  const { data, original } = editor.state
  const { setData } = editor.actions
  const slotConflict = rejection && matchesVenueSchedule(data, rejection.data) ? rejection.message : null
  const reservedSlotStarts = data.venueId === original.venueId ? original.slotStarts : []
  const availability = useVenueAvailability(data.venueId, data.bookingDate, reservedSlotStarts)
  const selectedSlotIds = getSelectableVenueSlotIds(data.slotStarts, availability.state.slots)
  const venues = availability.state.venues.some((venue) => venue.id === original.venueId)
    ? availability.state.venues
    : [{ id: original.venueId, name: original.venueName, description: original.venueDescription }, ...availability.state.venues]
  const events = !original.eventId || availability.state.events.some((event) => event.id === original.eventId)
    ? availability.state.events
    : [{ id: original.eventId, name: original.eventName ?? original.title, description: null }, ...availability.state.events]

  const setField = useCallback((field: VenueBookingTextField, value: string) => {
    setData((current) => ({ ...current, [field]: value }))
  }, [setData])

  const setVenue = useCallback((venueId: string) => {
    setData((current) => ({ ...current, venueId, slotStarts: [] }))
    clearError('venue-slots')
  }, [clearError, setData])

  const setEvent = useCallback((eventId: string) => {
    setData((current) => ({ ...current, eventId, eventOther: eventId === VENUE_EVENT_OTHER_ID ? current.eventOther : "" }))
  }, [setData])

  const setBookingDate = useCallback((date: Date) => {
    const bookingDate = formatCalendarDateKey(date)
    setData((current) => ({ ...current, bookingDate, slotStarts: [], recurrence: updateVenueRecurrenceForDate(current.recurrence, current.bookingDate, bookingDate) }))
    clearError('venue-slots')
  }, [clearError, setData])

  const setSlots = useCallback((slotStarts: string[]) => {
    setData((current) => ({ ...current, slotStarts }))
    clearError('venue-slots')
  }, [clearError, setData])

  const setRecurrence = useCallback((action: VenueRecurrenceAction) => {
    setData((current) => ({ ...current, recurrence: reduceVenueRecurrence(current.recurrence, action, current.bookingDate) }))
    clearError('recurrence')
    clearError('recurrence-end')
    clearError('venue-slots')
  }, [clearError, setData])

  async function save(): Promise<boolean> {
    if (slotConflict) return false
    if (data.slotStarts.length > 0 && availability.state.slots.length > 0 && selectedSlotIds.length === 0) {
      showValidation({ 'venue-slots': 'One or more times are no longer available. Choose a different time.' })
      return false
    }
    return editor.actions.save()
  }

  return {
    state: { ...editor.state, conflictFeedback: getTrackingConflictFeedback(editor, getVenueConflictFields(venues, events, availability.state.timeZone ?? original.timeZone)), saveDisabled: editor.state.saveDisabled || Boolean(slotConflict), selectedSlotIds,
      validationErrors: slotConflict ? { ...validation.state.errors, 'venue-slots': slotConflict } : validation.state.errors,
      availability: { ...availability.state, venues, events },
    },
    actions: { ...editor.actions, save, setField, setVenue, setEvent, setBookingDate, setSlots, setRecurrence, ...availability.actions },
  }
}
