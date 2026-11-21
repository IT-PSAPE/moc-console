import { Field } from "@base-ui/react/field"
import { cn } from "@moc/utils/cn"
import type { HTMLAttributes } from "react"

type FormFieldHintProps = HTMLAttributes<HTMLParagraphElement>

// Registers itself with the field so the control's `aria-describedby` points here.
export function FormFieldHint({ children, className, ...props }: FormFieldHintProps) {
    return <Field.Description className={cn("paragraph-xs text-tertiary", className)} {...props}>{children}</Field.Description>
}
