import { Input as BaseInput } from "@base-ui/react/input";
import { labelOverride } from "./label-override";
import { cn } from "@moc/utils/cn";
import { cv } from "@moc/utils/cv";
import type { ComponentProps, TextareaHTMLAttributes } from "react";
import { useAutoSizeTextArea } from "../../hooks/use-auto-size-text-area";

// `aria-label` is optional only because a visible `FormField` label can name
// the control; a textarea with no visible label must still pass `aria-label`.
type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
    ref?: React.Ref<HTMLTextAreaElement>
    state?: 'active' | 'inactive'
    style?: 'outline' | 'ghost'
}

const textAreaVariants = cv({
    base: [
        'w-full min-h-[4.5rem] resize-none overflow-hidden rounded-lg px-3 py-2',
        'text-primary field-text placeholder:text-quaternary transition-colors',
        'disabled:cursor-not-allowed disabled:bg-tertiary disabled:text-quaternary',
        'focus-within:outline-none',
        'aria-invalid:border-error aria-invalid:focus-within:ring-border-error/20',
    ],
    variants: {
        state: {
            active: [''],
            inactive: [''],
        },
        style: {
            outline: [
                'bg-primary border border-primary shadow-xs',
                'focus-within:border-brand focus-within:ring-3 focus-within:ring-border-brand/20',
                'disabled:border-primary',
            ],
            ghost: [
                'bg-transparent border border-transparent shadow-none',
                'hover:bg-secondary focus-within:bg-primary focus-within:border-brand',
            ],
        },
    },
    defaultVariants: {
        state: 'inactive',
    },
})

type ControlProps = ComponentProps<typeof BaseInput>

// Rendered through Base UI's field-aware control (as a `<textarea>`) so a
// surrounding `FormField` can wire `aria-describedby` / `aria-invalid`.
export function TextArea({ className, defaultValue, onInput, ref, style = 'outline', state, value, ...props }: TextAreaProps) {
    const { handleInput, setRef } = useAutoSizeTextArea({ onInput, ref, value: value ?? defaultValue })
    const controlProps = {
        ref: setRef,
        className: cn(textAreaVariants({ state, style }), className),
        defaultValue,
        onInput: handleInput,
        value,
        ...props,
        ...labelOverride(props),
    } as unknown as ControlProps

    return <BaseInput render={<textarea />} {...controlProps} />
}
