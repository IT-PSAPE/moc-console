import { createContext, useContext } from 'react'

type FormFieldContextValue = {
    state: {
        invalid: boolean
    }
    actions: {
        setInvalid: (invalid: boolean) => void
    }
    meta: Record<string, never>
}

export const FormFieldContext = createContext<FormFieldContextValue | null>(null)

export function useFormField() {
    const context = useContext(FormFieldContext)

    if (!context) {
        throw new Error('FormField parts must be used within a FormField')
    }

    return context
}
