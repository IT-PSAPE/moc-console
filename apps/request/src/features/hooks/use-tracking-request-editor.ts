import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import { useCallback, useMemo } from "react"
import { updateTrackedRequest } from "@/data/tracking-submissions"
import { getRequestStepErrors } from "@/features/public-flow-validation"
import { toRequestEditData } from "@/features/tracking-submission"
import { useRequestCategories } from "@/features/hooks/use-request-categories"
import { useStepValidation } from "@/features/hooks/use-step-validation"
import { useTrackingEditor } from "@/features/hooks/use-tracking-editor"
import { getRequestConflictFields, getTrackingConflictFeedback } from "@/features/tracking-conflict-fields"
import type { RequestFormData } from "@/types/request"
import type { TrackingRequestResult, TrackingResult } from "@/types/tracking"

const dateTimeFieldGroups: readonly (readonly (keyof RequestFormData)[])[] = [['dueDate', 'dueDateParts']]

export function useTrackingRequestEditor(result: TrackingRequestResult, onSaved: (submission: TrackingResult) => void, onRefreshed: (submission: TrackingResult) => void) {
  const validation = useStepValidation()
  const categoryOptions = useRequestCategories()
  const { validate: validateFields, clearError } = validation.actions
  const validate = useCallback((data: RequestFormData, original: TrackingRequestResult): boolean =>
    validateFields({ ...getRequestStepErrors(1, data, undefined, original.dueDate), ...getRequestStepErrors(2, data), ...getRequestStepErrors(3, data) }),
  [validateFields])
  const editor = useTrackingEditor({ result, toData: toRequestEditData, update: updateTrackedRequest, validate, onSaved, onRefreshed, fieldGroups: dateTimeFieldGroups })
  const { original } = editor.state
  const { setData } = editor.actions
  const categories = useMemo(() => categoryOptions.state.categories.some((category) => category.value === original.category)
    ? categoryOptions.state.categories
    : [{ value: original.category, label: original.categoryName }, ...categoryOptions.state.categories], [categoryOptions.state.categories, original.category, original.categoryName])

  const setField = useCallback((field: keyof RequestFormData, value: string) => {
    setData((current) => ({ ...current, [field]: value }))
    if (field === 'dueDate') {
      clearError('due-date-date')
      clearError('due-date-time')
    }
  }, [clearError, setData])

  const setDueDateParts = useCallback((value: DateTimeFieldsDraftValue) => {
    setData((current) => ({ ...current, dueDateParts: value.date && value.time ? undefined : value }))
  }, [setData])

  return {
    state: { ...editor.state, conflictFeedback: getTrackingConflictFeedback(editor, getRequestConflictFields(categories)), categories, categoriesError: categoryOptions.state.error, categoriesLoading: categoryOptions.state.loading, categoryAvailability: categoryOptions.state.categoryAvailability, validationErrors: validation.state.errors },
    actions: { ...editor.actions, setField, setDueDateParts, retryCategories: categoryOptions.actions.retry },
  }
}
