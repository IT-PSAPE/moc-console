import { Field } from "@base-ui/react/field"
import { cn } from "@moc/utils/cn"
import { useLayoutEffect, type HTMLAttributes } from "react"
import { useFormField } from "./form-field-context"

type FormFieldErrorProps = HTMLAttributes<HTMLDivElement>

// Mounting an error marks the whole field invalid (so the control gets
// `aria-invalid` and its error border) and links the message to the control
// through `aria-describedby`. `role="alert"` is the only announcement channel:
// no extra live region, so the message is read once.
export function FormFieldError({ children, className, ...props }: FormFieldErrorProps) {
    const { actions } = useFormField()
    const { setInvalid } = actions

    useLayoutEffect(() => {
        setInvalid(true)
        return () => setInvalid(false)
    }, [setInvalid])

    return <Field.Error match role="alert" className={cn("paragraph-xs text-error", className)} {...props}>{children}</Field.Error>
}
