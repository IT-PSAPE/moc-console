import { useId, type HTMLAttributes } from 'react'
import { Label } from '../display/text'

type CollectionOptionsGroupProps = HTMLAttributes<HTMLElement> & { label: string }

export function CollectionOptionsGroup({ children, label, ...props }: CollectionOptionsGroupProps) {
    const labelId = useId()
    return (
        <section role="group" aria-labelledby={labelId} {...props}>
            <Label.xs id={labelId} className="block pb-2 text-tertiary">{label}</Label.xs>
            {children}
        </section>
    )
}
