import { cloneElement, type LabelHTMLAttributes, type ReactElement, type ReactNode } from "react";
import { Field } from "@base-ui/react/field";
import { cn } from "@moc/utils/cn";
import { Label as TextLabel } from "@moc/ui/components/display/text";

type LabelProps = {
    label: string
    htmlFor?: string
    required?: boolean
    optional?: boolean
    disabled?: boolean
    className?: string
    render?: ReactElement<LabelHTMLAttributes<HTMLLabelElement>>
}

type FormFieldProps = Omit<LabelProps, 'render'> & {
    children: ReactNode
    fieldClassName?: string
}

export function FormField({ label, htmlFor, required, optional, disabled, className, fieldClassName, children }: FormFieldProps) {
    return (
        <Field.Root disabled={disabled} className={cn("flex min-w-0 flex-col gap-1.5", fieldClassName)}>
            <FormLabel render={<Field.Label />} label={label} htmlFor={htmlFor} required={required} optional={optional} disabled={disabled} className={className} />
            {children}
        </Field.Root>
    )
}

export function FormLabel({ label, htmlFor, required, optional, disabled, className, render = <label /> }: LabelProps) {
    return cloneElement(render, { ...(htmlFor ? { htmlFor } : {}), className: cn("flex justify-start items-center gap-0.5", className), children: <>
            <TextLabel.sm className={cn("font-medium text-secondary", disabled && "text-quaternary")}>{label}</TextLabel.sm>
            {required && <TextLabel.sm className="font-medium text-brand">*</TextLabel.sm>}
            {optional && <TextLabel.sm className="font-medium text-quaternary">(Optional)</TextLabel.sm>}
        </> })
}
