import { Field } from "@base-ui/react/field"
import { cn } from "@moc/utils/cn"
import { useMemo, useState, type ReactNode } from "react"
import { FormFieldContext } from "./form-field-context"
import { FormLabel, type FormLabelProps } from "./form-label"

const EMPTY_META: Record<string, never> = {}

type FormFieldRootProps = Omit<FormLabelProps, 'render'> & {
    children: ReactNode
    fieldClassName?: string
}

export function FormFieldRoot({ label, htmlFor, required, optional, disabled, className, fieldClassName, children }: FormFieldRootProps) {
    const [invalid, setInvalid] = useState(false)
    const value = useMemo(() => ({ state: { invalid }, actions: { setInvalid }, meta: EMPTY_META }), [invalid])

    return (
        <FormFieldContext.Provider value={value}>
            <Field.Root disabled={disabled} invalid={invalid || undefined} className={cn("flex min-w-0 flex-col gap-1.5", fieldClassName)}>
                <FormLabel render={<Field.Label />} label={label} htmlFor={htmlFor} required={required} optional={optional} disabled={disabled} className={className} />
                {children}
            </Field.Root>
        </FormFieldContext.Provider>
    )
}
