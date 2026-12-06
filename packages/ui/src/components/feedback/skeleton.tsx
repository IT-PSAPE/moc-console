import { cn } from '@moc/utils/cn'
import type { HTMLAttributes } from 'react'
import './skeleton.css'

type SkeletonProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'>

/** Decorative placeholder for content whose shape is already known. */
export function Skeleton({ className, ...props }: SkeletonProps) {
    return <span {...props} className={cn('moc-skeleton inline-block shrink-0 rounded-md', className)} data-slot="skeleton" aria-hidden="true" />
}
