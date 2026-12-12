import { cn } from '@moc/utils/cn'
import type { HTMLAttributes } from 'react'

type ButtonGroupProps = HTMLAttributes<HTMLDivElement> & {
    'aria-label'?: string
}

// Joins related Buttons and Button.Icons into one control. Each child keeps its
// own height, size and states; the group only squares the inner corners and
// overlaps neighbouring borders into a single 1px divider. Focus and hover
// lift the child above its neighbours so its ring and border are never cut off.
export function ButtonGroup({ children, className, ...props }: ButtonGroupProps) {
    return (
        <div
            role="group"
            className={cn(
                'inline-flex max-w-full items-stretch rounded-lg bg-primary shadow-xs',
                '[&>*]:relative [&>*]:!rounded-none [&>*]:!border [&>*]:!border-primary [&>*]:!shadow-none',
                '[&>*:first-child]:!rounded-l-lg [&>*:last-child]:!rounded-r-lg [&>*:not(:first-child)]:-ml-px',
                '[&>*]:hover:z-10 [&>*]:focus-visible:z-20',
                className,
            )}
            {...props}
        >
            {children}
        </div>
    )
}
