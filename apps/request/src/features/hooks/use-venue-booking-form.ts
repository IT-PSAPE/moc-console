import { useReducer, useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { VENUE_SLOT_MINUTES, VENUE_EVENT_OTHER_ID } from '@moc/types/venues'
import type { MocApiError } from '@moc/sdk'
import { submitPublicVenueBooking } from '@/data/submit-venue-booking'
import { getEmptyVenueBookingDraft, hasMeaningfulVenueBookingDraft, loadSubmissionDraft, type StoredSubmissionDraft } from '@/data/submission-draft-storage'
import { getVenueBookingStepErrors } from '@/features/public-flow-validation'
import { useStepValidation } from '@/features/hooks/use-step-validation'
import { publicVenueAvailabilityQueryKey, publicVenueListsQueryKey, useVenueAvailability } from '@/features/hooks/use-venue-availability'
import { useSubmissionAttempt } from '@/features/hooks/use-submission-attempt'
import { reduceVenueRecurrence, updateVenueRecurrenceForDate, type VenueRecurrenceAction } from '@/features/venue-recurrence'
import { getSelectableVenueSlotIds, matchesVenueSchedule, normalizeVenueSlotStarts } from '@/features/venue-slots'
import { formatCalendarDateKey } from '@/lib/utils'
import type { VenueBookingFormData, VenueBookingTextField } from '@/types/venue-booking'

export type VenueBookingWindow = {
  startsAt: string
  endsAt: string
}

type VenueBookingFormState = StoredSubmissionDraft<'venue'> & {
  dateAutomatic: boolean
}

type VenueBookingFormAction =
  | { type: 'SET_FIELD'; field: VenueBookingTextField; value: string }
  | { type: 'SET_VENUE'; venueId: string }
  | { type: 'SET_EVENT'; eventId: string }
  | { type: 'SET_BOOKING_DATE'; bookingDate: string }
  | { type: 'SET_DEFAULT_DATE'; bookingDate: string }
  | { type: 'SET_SLOTS'; slotStarts: string[] }
  | { type: 'SET_RECURRENCE'; action: VenueRecurrenceAction }
  | { type: 'NEXT_STEP' }
  | { type: 'PREV_STEP' }
  | { type: 'GO_TO_STEP'; step: number }

const LAST_STEP = 2

function getInitialState(initialData: VenueBookingFormData): VenueBookingFormState {
  const savedDraft = loadSubmissionDraft('venue')
  return savedDraft
    ? { ...savedDraft, dateAutomatic: false }
    : { step: 1, data: initialData, dateAutomatic: true }
}

// The booked window is derived from the selected (contiguous, chronological)
// slots rather than stored — it mirrors what public_submit_venue_booking
// itself computes (starts_at / ends_at) from the same slot_starts array.
function deriveBookingWindow(slotStarts: string[]): VenueBookingWindow | null {
  const slots = normalizeVenueSlotStarts(slotStarts)
  if (slots.length === 0 || slots.some(slot => !Number.isFinite(Date.parse(slot)))) return null

  const startsAt = slots[0]
  const lastSlotStart = new Date(slots[slots.length - 1])
  const endsAt = new Date(lastSlotStart.getTime() + VENUE_SLOT_MINUTES * 60_000).toISOString()

  return { startsAt, endsAt }
}

function reducer(state: VenueBookingFormState, action: VenueBookingFormAction): VenueBookingFormState {
  switch (action.type) {
    case 'SET_FIELD':
      return { ...state, data: { ...state.data, [action.field]: action.value } }
    case 'SET_VENUE':
      return { ...state, data: { ...state.data, venueId: action.venueId, slotStarts: [] } }
    case 'SET_EVENT':
      // Moving off "Other" drops the description that only belonged to it.
      return {
        ...state,
        data: {
          ...state.data,
          eventId: action.eventId,
          eventOther: action.eventId === VENUE_EVENT_OTHER_ID ? state.data.eventOther : '',
        },
      }
    case 'SET_DEFAULT_DATE':
      return { ...state, data: { ...state.data, bookingDate: action.bookingDate } }
    case 'SET_BOOKING_DATE':
      return { ...state, dateAutomatic: false, data: { ...state.data, bookingDate: action.bookingDate, slotStarts: [], recurrence: updateVenueRecurrenceForDate(state.data.recurrence, state.data.bookingDate, action.bookingDate) } }
    case 'SET_SLOTS':
      return { ...state, data: { ...state.data, slotStarts: action.slotStarts } }
    case 'SET_RECURRENCE':
      return { ...state, data: { ...state.data, recurrence: reduceVenueRecurrence(state.data.recurrence, action.action, state.data.bookingDate) } }
    case 'NEXT_STEP':
      return { ...state, step: Math.min(state.step + 1, LAST_STEP) }
    case 'PREV_STEP':
      return { ...state, step: Math.max(state.step - 1, 1) }
    case 'GO_TO_STEP':
      return { ...state, step: action.step }
  }
}

const errorIdByField: Record<VenueBookingTextField, string> = {
  requestedBy: 'requested-by',
  eventOther: 'event-other',
}

type SelectionRejection = {
  field: 'venue' | 'event' | 'venue-slots'
  attemptedData: VenueBookingFormData
}

type ReviewIssue = { title: string; description: string; actionLabel: string; field?: SelectionRejection['field']; retry?: 'lists' | 'slots' }

function rejectionField(code: string | undefined): SelectionRejection['field'] | undefined {
  if (code === 'venue_slot_conflict') return 'venue-slots'
  if (code === 'venue_unavailable') return 'venue'
  if (code === 'venue_event_unavailable') return 'event'
}

function getSelectionIssue(
  data: VenueBookingFormData,
  availability: ReturnType<typeof useVenueAvailability>['state'],
  selectedSlotIds: string[],
  rejection: SelectionRejection | null,
): ReviewIssue | null {
  if (availability.listsError) return {
    title: "Booking options couldn't be loaded", description: 'Retry to check which venues and events are available.', actionLabel: 'Retry', retry: 'lists',
  }
  if (!availability.listsLoading && availability.venues.length === 0) return {
    title: 'No venues are available', description: 'Try again later.', actionLabel: 'Retry', retry: 'lists',
  }
  const rejectedData = rejection?.attemptedData
  if (!availability.listsLoading && data.venueId && (!availability.selectedVenue || (rejection?.field === 'venue' && rejectedData?.venueId === data.venueId))) return {
    title: 'Venue unavailable', description: 'This venue is no longer available for booking. Choose another venue to continue.', actionLabel: 'Choose another venue', field: 'venue',
  }
  if (!availability.listsLoading && data.eventId && data.eventId !== VENUE_EVENT_OTHER_ID && (
    !availability.events.some(event => event.id === data.eventId) || (rejection?.field === 'event' && rejectedData?.eventId === data.eventId)
  )) return {
    title: 'Event unavailable', description: 'This event is no longer available. Choose another event or describe it under Other.', actionLabel: 'Choose another event', field: 'event',
  }
  if (availability.slotsError) return {
    title: "Availability couldn't be loaded", description: 'Retry to check your selected times.', actionLabel: 'Retry', retry: 'slots',
  }
  const selectedTimesUnavailable = !availability.slotsLoading && data.slotStarts.length > 0 && selectedSlotIds.length === 0
  const scheduleRejected = rejection?.field === 'venue-slots' && matchesVenueSchedule(data, rejection.attemptedData)
  if (selectedTimesUnavailable || scheduleRejected) return {
    title: 'Selected times unavailable', description: 'One or more times are no longer available. Choose a different time or repeat pattern.', actionLabel: 'Change booking times', field: 'venue-slots',
  }
  return null
}

export function useVenueBookingForm() {
  const queryClient = useQueryClient()
  const [initialData] = useState<VenueBookingFormData>(() => getEmptyVenueBookingDraft(formatCalendarDateKey(new Date())))
  const [state, dispatch] = useReducer(reducer, initialData, getInitialState)
  const [rejection, setRejection] = useState<SelectionRejection | null>(null)
  const availability = useVenueAvailability(state.data.venueId, state.data.bookingDate)
  const defaultDate = formatCalendarDateKey(availability.state.today)
  const selectedSlotIds = getSelectableVenueSlotIds(state.data.slotStarts, availability.state.slots)
  const issue = getSelectionIssue(state.data, availability.state, selectedSlotIds, rejection)
  const validation = useStepValidation()
  const { errors: validationErrors } = validation.state
  const { clearError, validate, validateSteps } = validation.actions

  const onFailure = useCallback((failure: MocApiError, attemptedData: VenueBookingFormData): void => {
    const field = rejectionField(failure.code)
    if (!field) return
    setRejection({ field, attemptedData })
    const queryKey = field === 'venue-slots'
      ? publicVenueAvailabilityQueryKey(attemptedData.venueId, attemptedData.bookingDate)
      : publicVenueListsQueryKey
    void queryClient.invalidateQueries({ queryKey, exact: true })
  }, [queryClient])

  const attempt = useSubmissionAttempt({
    kind: 'venue', draft: state, submit: submitPublicVenueBooking,
    hasMeaningfulChanges: hasMeaningfulVenueBookingDraft(state.data, { ...initialData, bookingDate: defaultDate }),
    onFailure,
  })

  if (availability.state.timeZone && state.dateAutomatic && state.data.slotStarts.length === 0 && state.data.bookingDate !== defaultDate) {
    dispatch({ type: 'SET_DEFAULT_DATE', bookingDate: defaultDate })
  }

  const setField = useCallback((field: VenueBookingTextField, value: string) => {
    dispatch({ type: 'SET_FIELD', field, value })
    clearError(errorIdByField[field])
  }, [clearError])

  const setVenue = useCallback((venueId: string) => {
    dispatch({ type: 'SET_VENUE', venueId })
    clearError('venue')
    clearError('venue-slots')
  }, [clearError])

  const setEvent = useCallback((eventId: string) => {
    dispatch({ type: 'SET_EVENT', eventId })
    clearError('event')
    clearError('event-other')
  }, [clearError])

  const setBookingDate = useCallback((date: Date) => {
    dispatch({ type: 'SET_BOOKING_DATE', bookingDate: formatCalendarDateKey(date) })
    clearError('venue-slots')
  }, [clearError])

  const setSlots = useCallback((slotStarts: string[]) => {
    dispatch({ type: 'SET_SLOTS', slotStarts })
    clearError('venue-slots')
  }, [clearError])

  const setRecurrence = useCallback((action: VenueRecurrenceAction) => {
    dispatch({ type: 'SET_RECURRENCE', action })
    clearError('recurrence')
    clearError('recurrence-end')
    clearError('venue-slots')
  }, [clearError])

  const nextStep = useCallback(() => {
    dispatch({ type: 'NEXT_STEP' })
  }, [])

  const prevStep = useCallback(() => {
    dispatch({ type: 'PREV_STEP' })
  }, [])

  const recoverSelection = useCallback((): void => {
    if (issue?.retry === 'lists') {
      void availability.actions.retryLists()
    } else if (issue?.retry === 'slots') {
      void availability.actions.retrySlots()
    } else if (issue?.field) {
      dispatch({ type: 'GO_TO_STEP', step: 1 })
      validate({ [issue.field]: issue.description })
    }
  }, [availability.actions, issue, validate])

  // The primary action stays pressable while availability is unavailable; pressing it names the blocker in the step's error summary.
  const explainBlocked = useCallback((): void => {
    const { listsError, slotsError, listsLoading, slotsLoading } = availability.state
    const unavailableReason = listsLoading || slotsLoading ? 'Venue availability is still loading. Try again in a moment.' : listsError ?? slotsError ?? 'No venues are available right now.'
    validate({ venue: issue?.description ?? unavailableReason })
  }, [availability.state, issue, validate])

  const validateCurrentStep = useCallback(() => {
    function errorsForStep(step: number) {
      const errors = getVenueBookingStepErrors(step, state.data)
      return step === 1 && issue?.field ? { ...errors, [issue.field]: issue.description } : errors
    }
    function showInvalidStep(step: number) { dispatch({ type: 'GO_TO_STEP', step }) }
    return validateSteps(state.step, LAST_STEP, errorsForStep, showInvalidStep, attempt.state.canReplay)
  }, [attempt.state.canReplay, issue, state.step, state.data, validateSteps])

  const loadingAvailability = availability.state.listsLoading || availability.state.slotsLoading
  const canReplay = state.step === LAST_STEP && attempt.state.canReplay
  const canContinue = canReplay || (!loadingAvailability && !availability.state.listsError && !availability.state.slotsError
    && availability.state.venues.length > 0 && (state.step !== LAST_STEP || !issue))
  const eventName = state.data.eventId === VENUE_EVENT_OTHER_ID ? state.data.eventOther
    : availability.state.events.find(event => event.id === state.data.eventId)?.name
  const showIssue = state.step === LAST_STEP ? issue : null
  const error = showIssue?.field && rejectionField(attempt.state.failure?.code) === showIssue.field ? null : attempt.state.error

  return {
    state: { ...state, submitting: attempt.state.submitting, error, validationErrors, bookingWindow: deriveBookingWindow(state.data.slotStarts),
      issue: showIssue, selectedSlotIds, eventName, loadingAvailability: loadingAvailability && !canReplay, canContinue,
    },
    availability,
    actions: { setField, setVenue, setEvent, setBookingDate, setSlots, setRecurrence, nextStep, prevStep, recoverSelection, explainBlocked, submit: attempt.actions.submit, validateCurrentStep },
    meta: { isLastStep: state.step === LAST_STEP, totalSteps: LAST_STEP },
  }
}
