import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import { useQuery } from '@tanstack/react-query'
import type { PublicEquipmentKit } from '@moc/types/equipment'
import { fetchPublicEquipmentKits } from '@/data/fetch-equipment-kits'
import { workspaceId } from '@/lib/workspace'
import type { MocApiError } from '@moc/sdk'
import { useReducer, useCallback } from 'react'
import { submitPublicBookingBatch } from '@/data/submit-booking'
import { getEmptyBookingDraft, hasMeaningfulBookingDraft, loadSubmissionDraft } from '@/data/submission-draft-storage'
import type { StoredSubmissionDraft } from '@/data/submission-draft-storage'
import { getBookingSchedule, getBookingStepErrors } from '@/features/public-flow-validation'
import { setEquipmentQuantity } from '@/features/requested-equipment'
import { useStepValidation } from '@/features/hooks/use-step-validation'
import { useSubmissionAttempt } from '@/features/hooks/use-submission-attempt'
import type { BookingFormData } from '@/types/booking'
import { formatBrowserDateTimeInput } from '@/lib/utils'

type BookingFormState = StoredSubmissionDraft<'booking'>
const LAST_STEP = 3

type BookingFormAction =
  | { type: 'SET_EQUIPMENT_QUANTITY'; label: string; quantity: number }
  | { type: 'APPLY_KIT'; kit: PublicEquipmentKit }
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
    case 'SET_EQUIPMENT_QUANTITY':
      return { ...state, data: setEquipmentQuantity(state.data, action.label, action.quantity) }
    case 'APPLY_KIT':
      return {
        ...state,
        data: Object.entries(action.kit.quantities).reduce(
          (data, [label, quantity]) => setEquipmentQuantity(data, label, quantity), state.data,
        ),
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
  const kits = useQuery({
    queryKey: ['public', workspaceId, 'equipment-kits'],
    queryFn: fetchPublicEquipmentKits,
    enabled: state.step === 2,
  })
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

  const changeEquipmentQuantity = useCallback((label: string, quantity: number) => {
    dispatch({ type: 'SET_EQUIPMENT_QUANTITY', label, quantity })
    clearError('booking-equipment')
  }, [clearError])

  function applyKit(kit: PublicEquipmentKit): void {
    dispatch({ type: 'APPLY_KIT', kit })
    clearError('booking-equipment')
  }

  function retryKits(): void {
    void kits.refetch()
  }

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
      ...state, ...attempt.state, validationErrors, kits: kits.data,
      kitsError: kits.data === undefined && kits.error ? kits.error.message : null,
      orderError: state.step === 1 ? getBookingSchedule(state.data).orderError : undefined,
      checkoutLabel: state.step === LAST_STEP ? formatBrowserDateTimeInput(state.data.checkedOutAt) : '',
      expectedReturnLabel: state.step === LAST_STEP ? formatBrowserDateTimeInput(state.data.expectedReturnAt) : '',
    },
    actions: { changeEquipmentQuantity, applyKit, retryKits, setField, setCheckedOutAtParts, setExpectedReturnAtParts, nextStep, prevStep, submit: attempt.actions.submit, validateCurrentStep },
  }
}
