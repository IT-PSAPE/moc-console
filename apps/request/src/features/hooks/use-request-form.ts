import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import { useQueryClient } from '@tanstack/react-query'
import type { MocApiError } from '@moc/sdk'
import { useReducer, useCallback, useEffect } from 'react'
import { submitPublicRequest } from '@/data/submit-request'
import { getEmptyRequestDraft, hasMeaningfulRequestDraft, loadSubmissionDraft } from '@/data/submission-draft-storage'
import type { StoredSubmissionDraft } from '@/data/submission-draft-storage'
import { getRequestCategoryError, getRequestStepErrors } from '@/features/public-flow-validation'
import { requestCategoriesQueryKey, useRequestCategories } from '@/features/hooks/use-request-categories'
import { useStepValidation } from '@/features/hooks/use-step-validation'
import { useSubmissionAttempt } from '@/features/hooks/use-submission-attempt'
import type { RequestFormData } from '@/types/request'
import { formatBrowserDateTimeInput } from '@/lib/utils'

type RequestFormState = StoredSubmissionDraft<'request'>
const LAST_STEP = 4

type RequestFormAction =
  | { type: 'SET_FIELD'; field: keyof RequestFormData; value: string }
  | { type: 'SET_DATE_PARTS'; value: DateTimeFieldsDraftValue }
  | { type: 'NEXT_STEP' }
  | { type: 'PREV_STEP' }
  | { type: 'GO_TO_STEP'; step: number }

function getInitialData(): RequestFormData {
  return getEmptyRequestDraft()
}

function getInitialState(): RequestFormState {
  const savedDraft = loadSubmissionDraft('request')
  return savedDraft
    ? savedDraft
    : { step: 1, data: getInitialData() }
}

function reducer(state: RequestFormState, action: RequestFormAction): RequestFormState {
  switch (action.type) {
    case 'SET_FIELD':
      return { ...state, data: { ...state.data, [action.field]: action.value } }
    case 'SET_DATE_PARTS':
      return { ...state, data: { ...state.data, dueDateParts: action.value } }
    case 'NEXT_STEP':
      return { ...state, step: Math.min(state.step + 1, LAST_STEP) }
    case 'PREV_STEP':
      return { ...state, step: Math.max(state.step - 1, 1) }
    case 'GO_TO_STEP':
      return { ...state, step: action.step }
  }
}

const errorIdByField: Partial<Record<keyof RequestFormData, string>> = {
  title: 'title',
  requestedBy: 'requested-by',
  category: 'category',
  dueDate: 'due-date-date',
  who: 'who',
  what: 'what',
  whenText: 'when-text',
  whereText: 'where-text',
  why: 'why',
  how: 'how',
  flow: 'flow',
}

export function useRequestForm() {
  const queryClient = useQueryClient()
  const [state, dispatch] = useReducer(reducer, undefined, getInitialState)
  const categoryOptions = useRequestCategories()
  const { categories, categoryAvailability, loading } = categoryOptions.state
  const defaultCategory = categories[0]?.value ?? ''
  const validation = useStepValidation()
  const { errors: validationErrors } = validation.state
  const { clearError, validate, validateSteps } = validation.actions

  const onFailure = useCallback((failure: MocApiError): void => {
    if (failure.code === 'invalid_input') {
      void queryClient.resetQueries({ queryKey: requestCategoriesQueryKey, exact: true })
    }
  }, [queryClient])

  const attempt = useSubmissionAttempt({
    kind: 'request', draft: state, submit: submitPublicRequest,
    hasMeaningfulChanges: hasMeaningfulRequestDraft(state.data, defaultCategory),
    onFailure,
  })
  const isLastStep = state.step === LAST_STEP
  const canReplay = isLastStep && attempt.state.canReplay
  const selectedCategory = categories.find(category => category.value === state.data.category)
  const categoryIssue = isLastStep && !canReplay && !categoryAvailability.unavailable
    ? getRequestCategoryError(state.data.category, categories.map(category => category.value))
    : undefined
  const canContinue = canReplay || (!categoryAvailability.unavailable && !categoryIssue)
  const categoryName = selectedCategory?.label ?? state.data.category
  const hasCategoryRecovery = categoryIssue || categoryAvailability.unavailable
  const error = hasCategoryRecovery && attempt.state.failure?.code === 'invalid_input' ? null : attempt.state.error

  useEffect(() => {
    const firstCategory = categories[0]
    if (attempt.state.submitting || canReplay || !firstCategory || state.data.category) return
    dispatch({ type: 'SET_FIELD', field: 'category', value: firstCategory.value })
  }, [categories, state.data.category, attempt.state.submitting, canReplay])

  const setField = useCallback((field: keyof RequestFormData, value: string) => {
    dispatch({ type: 'SET_FIELD', field, value })
    const errorId = errorIdByField[field]
    if (errorId) clearError(errorId)
    if (field === 'dueDate') clearError('due-date-time')
  }, [clearError])

  const setDueDateParts = useCallback((value: DateTimeFieldsDraftValue) => {
    dispatch({ type: 'SET_DATE_PARTS', value })
  }, [])

  const nextStep = useCallback(() => {
    dispatch({ type: 'NEXT_STEP' })
  }, [])

  const prevStep = useCallback(() => {
    dispatch({ type: 'PREV_STEP' })
  }, [])

  const recoverCategory = useCallback((): void => {
    if (!categoryIssue) return
    dispatch({ type: 'GO_TO_STEP', step: 1 })
    validate({ category: categoryIssue })
  }, [categoryIssue, validate])

  // The primary action stays pressable while categories are unavailable; pressing it names the blocker in the step's error summary.
  const explainBlocked = useCallback((): void => {
    const unavailableReason = loading ? 'Categories are still loading. Try again in a moment.' : 'Categories are unavailable. Retry loading them, then continue.'
    const reason = categoryIssue ?? (categoryAvailability.unavailable ? unavailableReason : undefined)
    if (reason) validate({ category: reason })
  }, [categoryAvailability.unavailable, categoryIssue, loading, validate])

  const validateCurrentStep = useCallback(() => {
    function errorsForStep(step: number) { return getRequestStepErrors(step, state.data, categories.map((category) => category.value)) }
    function showInvalidStep(step: number) { dispatch({ type: 'GO_TO_STEP', step }) }
    return validateSteps(state.step, LAST_STEP, errorsForStep, showInvalidStep, canReplay)
  }, [state.step, state.data, categories, validateSteps, canReplay])

  return {
    state: {
      ...state, submitting: attempt.state.submitting, error, validationErrors,
      canContinue, categoryIssue, categoryName, loadingCategories: loading && !canReplay,
      dueDateLabel: isLastStep ? formatBrowserDateTimeInput(state.data.dueDate) : '',
    },
    categoryOptions,
    actions: { setField, setDueDateParts, nextStep, prevStep, recoverCategory, explainBlocked, submit: attempt.actions.submit, validateCurrentStep },
    meta: { isLastStep, totalSteps: LAST_STEP },
  }
}
