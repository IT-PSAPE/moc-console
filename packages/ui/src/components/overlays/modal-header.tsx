import { Drawer as BaseDrawer } from '@base-ui/react/drawer'
import { cn } from '@moc/utils/cn'
import type { HTMLAttributes, ReactNode } from 'react'
import { X } from '../../icons'
import { Button } from '../controls/button'
import { overlayHeaderClassName } from './overlay-primitives'

type ModalHeaderProps = HTMLAttributes<HTMLDivElement> & {
    description?: ReactNode
}

// The title is a real <h2> that names the dialog. The close button always
// renders and is a sibling of the title, so it never pollutes the dialog's
// accessible name. It closes through Base UI, so the modal's `onOpenChange`
// (and any close guard) still runs.
export function ModalHeader({ children, className, description, ...props }: ModalHeaderProps) {
    return (
        <div className={cn(overlayHeaderClassName, className)} {...props}>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <BaseDrawer.Title render={<h2 />} className="label-md text-primary">{children}</BaseDrawer.Title>
                {description ? <BaseDrawer.Description render={<div />}>{description}</BaseDrawer.Description> : null}
            </div>
            <BaseDrawer.Close render={<Button.Icon variant="ghost" size="sm" aria-label="Close" icon={<X />} className="shrink-0" />} />
        </div>
    )
}
