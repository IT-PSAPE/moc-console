import { cn } from "@moc/utils/cn"
import type { HTMLAttributes } from "react"

// A header row for a list whose rows line their trailing controls up in columns.
// Hidden on phones, where rows stack; the controls keep their own accessible names.
function ListColumnHeadersRoot({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div aria-hidden="true" className={cn("flex h-9 items-center gap-3 bg-secondary px-4 label-xs font-semibold text-quaternary landscape:hidden", className)} {...props}>
            {children}
        </div>
    )
}

function ListColumnHeadersColumn({ children, className, ...props }: HTMLAttributes<HTMLSpanElement>) {
    return <span className={cn("block min-w-0 truncate", className)} {...props}>{children}</span>
}

export const ListColumnHeaders = Object.assign(ListColumnHeadersRoot, {
    Root: ListColumnHeadersRoot,
    Column: ListColumnHeadersColumn,
})
