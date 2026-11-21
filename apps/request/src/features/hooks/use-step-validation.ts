import { useCallback, useState } from 'react'

export type StepValidationErrors = Record<string, string>

function focusField(id: string) {
  requestAnimationFrame(() => {
    document.getElementById(id)?.focus()
  })
}

export function useStepValidation() {
  const [errors, setErrors] = useState<StepValidationErrors>({})

  const validate = useCallback((nextErrors: StepValidationErrors): boolean => {
    setErrors(nextErrors)

    const firstInvalidField = Object.keys(nextErrors)[0]
    if (firstInvalidField) {
      focusField(firstInvalidField)
      return false
    }

    return true
  }, [])

  const clearError = useCallback((id: string) => {
    setErrors((currentErrors) => {
      if (!currentErrors[id]) return currentErrors

      const remainingErrors = { ...currentErrors }
      delete remainingErrors[id]
      return remainingErrors
    })
  }, [])

  const validateSteps = useCallback((step: number, lastStep: number, getErrors: (step: number) => StepValidationErrors, onInvalidStep: (step: number) => void, canReplay: boolean = false): boolean => {
    // The keyed submit can recover an existing receipt before it checks current form rules.
    if (step === lastStep && canReplay) return validate({})
    const first = step === lastStep ? 1 : step
    for (let current = first; current <= step; current += 1) {
      const nextErrors = getErrors(current)
      if (Object.keys(nextErrors).length > 0) {
        onInvalidStep(current)
        return validate(nextErrors)
      }
    }
    return validate({})
  }, [validate])

  return {
    state: { errors },
    actions: { validate, clearError, validateSteps },
  }
}
