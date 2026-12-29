import type { HTMLAttributes } from 'react'
import { cn } from '@moc/utils/cn'

/** Checkboxes in two columns. The margins take back the space inside each row, so a group's gaps are measured from its text. */
export function CollectionOptionsGrid({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <div className={cn('grid grid-cols-2 -my-1.5 gap-x-4 landscape:-my-3', className)} {...props}>{children}</div>
}
