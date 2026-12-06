import { cloneElement, type LabelHTMLAttributes, type ReactElement } from "react";
import { cn } from "@moc/utils/cn";
import { Label as TextLabel } from "@moc/ui/components/display/text";

export type FormLabelProps = {
    label: string
    htmlFor?: string
    required?: boolean
    optional?: boolean
    disabled?: boolean
    className?: string
    render?: ReactElement<LabelHTMLAttributes<HTMLLabelElement>>
}

// The required `*` is decorative: the control itself carries `required` /
// `aria-required`, so the glyph is hidden from assistive technology.
export function FormLabel({ label, htmlFor, required, optional, disabled, className, render = <label /> }: FormLabelProps) {
    return cloneElement(render, { ...(htmlFor ? { htmlFor } : {}), className: cn("flex justify-start items-center gap-0.5", className), children: <>
            <TextLabel.sm className={cn("min-w-0 font-medium text-secondary [overflow-wrap:anywhere]", disabled && "text-quaternary")}>{label}</TextLabel.sm>
            {required && <TextLabel.sm aria-hidden="true" className="font-medium text-brand">*</TextLabel.sm>}
            {optional && <TextLabel.sm className="font-medium text-quaternary">(Optional)</TextLabel.sm>}
        </> })
}
