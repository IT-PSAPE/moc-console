import { cn } from '@moc/utils/cn'
import type { FormEvent, FormHTMLAttributes } from 'react'

type ModalFormProps = Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> & {
    onSubmit: () => void
}

// Wraps `Modal.Content` + `Modal.Footer` so Enter in a field submits and the
// primary footer button can be `type="submit"`. Browser validation bubbles are
// off: the handler owns validation and shows errors through `FormField.Error`.
export function ModalForm({ children, className, onSubmit, ...props }: ModalFormProps) {
    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        event.stopPropagation()
        onSubmit()
    }

    return (
        <form noValidate className={cn('flex min-h-0 flex-1 flex-col', className)} onSubmit={handleSubmit} {...props}>
            {children}
        </form>
    )
}
