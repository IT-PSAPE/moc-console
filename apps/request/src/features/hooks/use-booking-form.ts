import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import type { MocApiError } from '@moc/sdk'
import { useReducer, useCallback } from 'react'
import { submitPublicBookingBatch } from '@/data/submit-booking'
import { getEmptyBookingDraft, hasMeaningfulBookingDraft, loadSubmissionDraft } from '@/data/submission-draft-storage'
import type { StoredSubmissionDraft } from '@/data/submission-draft-storage'
import { getBookingSchedule, getBookingStepErrors } from '@/features/public-flow-validation'
import { useStepValidation } from '@/features/hooks/use-step-validation'
import { useSubmissionAttempt } from '@/features/hooks/use-submission-attempt'
import type { BookingFormData } from '@/types/booking'
import { formatBrowserDateTimeInput } from '@/lib/utils'

type BookingFormState = StoredSubmissionDraft<'booking'>
const LAST_STEP = 3

type BookingFormAction =
  | { type: 'TOGGLE_REQUESTED_EQUIPMENT'; label: string }
  | { type: 'SET_FIELD'; field: keyof BookingFormData; value: string }
  | { type: 'SET_DATE_PARTS'; field: 'checkedOutAtParts' | 'expectedReturnAtParts'; value: DateTimeFieldsDraftValue }
  | { type: 'NEXT_STEP' }
  | { type: 'PREV_STEP' }
  | { type: 'GO_TO_STEP'; step: number }

function getInitialState(): BookingFormState {
  const savedDraft = loadSubmissionDraft('booking')
  return savedDraft
    ? savedDraft
    : { step: 1, data: getEmptyBookingDraft() }
}

function reducer(state: BookingFormState, action: BookingFormAction): BookingFormState {
  switch (action.type) {
    case 'TOGGLE_REQUESTED_EQUIPMENT': {
      const labels = state.data.requestedEquipment
      const next = labels.includes(action.label)
        ? labels.filter((label) => label !== action.label)
        : [...labels, action.label]
      return { ...state, data: { ...state.data, requestedEquipment: next } }
    }
    case 'SET_FIELD':
      return { ...state, data: { ...state.data, [action.field]: action.value } }
    case 'SET_DATE_PARTS':
      return { ...state, data: { ...state.data, [action.field]: action.value } }
    case 'NEXT_STEP':
      return { ...state, step: Math.min(state.step + 1, LAST_STEP) }
    case 'PREV_STEP':
      return { ...state, step: Math.max(state.step - 1, 1) }
    case 'GO_TO_STEP':
      return { ...state, step: action.step }
  }
}

const errorIdByField: Partial<Record<keyof BookingFormData, string>> = {
  title: 'title',
  bookedBy: 'booked-by',
  checkedOutAt: 'checkout-date',
  expectedReturnAt: 'expected-return-date',
  requestedEquipment: 'booking-equipment',
  otherEquipment: 'booking-equipment',
}

export function useBookingForm() {
  const [state, dispatch] = useReducer(reducer, undefined, getInitialState)
  const validation = useStepValidation()
  const { errors: validationErrors } = validation.state
  const { clearError, validateSteps } = validation.actions

  const validateDraft = useCallback((step: number, data: BookingFormData, canReplay?: boolean): boolean => {
    function errorsForStep(currentStep: number) { return getBookingStepErrors(currentStep, data) }
    function showInvalidStep(currentStep: number) { dispatch({ type: 'GO_TO_STEP', step: currentStep }) }
    return validateSteps(step, LAST_STEP, errorsForStep, showInvalidStep, canReplay)
  }, [validateSteps])

  const onFailure = useCallback((failure: MocApiError, attemptedData: BookingFormData): void => {
    if (failure.code === 'invalid_input') validateDraft(LAST_STEP, attemptedData)
  }, [validateDraft])

  const attempt = useSubmissionAttempt({
    kind: 'booking', draft: state, submit: submitPublicBookingBatch,
    hasMeaningfulChanges: hasMeaningfulBookingDraft(state.data),
    onFailure,
  })

  const toggleRequestedEquipment = useCallback((label: string) => {
    dispatch({ type: 'TOGGLE_REQUESTED_EQUIPMENT', label })
    clearError('booking-equipment')
  }, [clearError])

  const setField = useCallback((field: keyof BookingFormData, value: string) => {
    dispatch({ type: 'SET_FIELD', field, value })
    const errorId = errorIdByField[field]
    if (errorId) clearError(errorId)
    if (field === 'checkedOutAt') {
      clearError('checkout-time')
      clearError('expected-return-date')
    }
    if (field === 'expectedReturnAt') clearError('expected-return-time')
  }, [clearError])

  const setCheckedOutAtParts = useCallback((value: DateTimeFieldsDraftValue) => {
    dispatch({ type: 'SET_DATE_PARTS', field: 'checkedOutAtParts', value })
  }, [])

  const setExpectedReturnAtParts = useCallback((value: DateTimeFieldsDraftValue) => {
    dispatch({ type: 'SET_DATE_PARTS', field: 'expectedReturnAtParts', value })
  }, [])

  const nextStep = useCallback(() => {
    dispatch({ type: 'NEXT_STEP' })
  }, [])

  const prevStep = useCallback(() => {
    dispatch({ type: 'PREV_STEP' })
  }, [])

  const validateCurrentStep = useCallback(() => {
    return validateDraft(state.step, state.data, attempt.state.canReplay)
  }, [state.step, state.data, attempt.state.canReplay, validateDraft])

  return {
    state: {
      ...state, ...attempt.state, validationErrors,
      orderError: state.step === 1 ? getBookingSchedule(state.data).orderError : undefined,
      checkoutLabel: state.step === LAST_STEP ? formatBrowserDateTimeInput(state.data.checkedOutAt) : '',
      expectedReturnLabel: state.step === LAST_STEP ? formatBrowserDateTimeInput(state.data.expectedReturnAt) : '',
    },
    actions: { toggleRequestedEquipment, setField, setCheckedOutAtParts, setExpectedReturnAtParts, nextStep, prevStep, submit: attempt.actions.submit, validateCurrentStep },
  }
}
